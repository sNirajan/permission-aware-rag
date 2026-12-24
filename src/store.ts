// Saves documents and their chunks in Postgres. Running it again changes nothing
// when the documents are the same, and pays only for text it has not seen before.
import crypto from "node:crypto";
import type pg from "pg";
import { transaction, withLock } from "./db.ts";

export type Section = { section: string; content: string };
export type StoredDocument = { tenant: string; file: string; title: string; status: string; chunks: Section[] };
export type Embedder = { model: string; embed: (texts: string[]) => Promise<number[][]> };
export type SaveResult = { unchanged: number; saved: number; removed: number; embedded: number; reused: number };

const hashOf = ({ title, status, chunks }: StoredDocument) =>
  crypto.createHash("sha256").update(JSON.stringify([title, status, chunks.map((c) => [c.section, c.content])])).digest("hex");

const keyOf = (d: { tenant: string; file: string }) => `${d.tenant}/${d.file}`;

// `documents` is the complete set: a stored document that is not in it is removed.
export async function saveDocuments(pool: pg.Pool, documents: StoredDocument[], embedder: Embedder): Promise<SaveResult> {
  if (documents.length === 0) throw new Error("No documents to save. Refusing to empty the database.");
  if (new Set(documents.map(keyOf)).size !== documents.length) throw new Error("The same document is listed twice.");

  // The lock stops two ingests from paying for the same work at the same time.
  return withLock(pool, "ingest", async (client) => {
    const result: SaveResult = { unchanged: 0, saved: 0, removed: 0, embedded: 0, reused: 0 };
    const { rows } = await client.query<{ id: string; tenant: string; file: string; hash: string; model: string }>(
      "select id, tenant_id as tenant, file, content_hash as hash, embedding_model as model from documents",
    );
    const stored = new Map(rows.map((r) => [keyOf(r), r]));

    // First, so a document that moved to another owner is not searchable under the old one.
    const wanted = new Set(documents.map(keyOf));
    const gone = rows.filter((r) => !wanted.has(keyOf(r))).map((r) => r.id);
    if (gone.length > 0) await client.query("delete from documents where id = any($1::bigint[])", [gone]);
    result.removed = gone.length;

    for (const doc of documents) {
      const old = stored.get(keyOf(doc));
      const hash = hashOf(doc);
      if (old && old.hash === hash && old.model === embedder.model) {
        result.unchanged++;
        continue;
      }

      // Vectors of text we already have, but only when the same model made them.
      const vectors = new Map<string, string>();
      if (old && old.model === embedder.model) {
        const known = await client.query<{ content: string; embedding: string }>("select content, embedding::text from chunks where document_id = $1", [old.id]);
        for (const row of known.rows) vectors.set(row.content, row.embedding);
      }
      const missing = [...new Set(doc.chunks.map((c) => c.content))].filter((text) => !vectors.has(text));
      // Before the transaction: a slow call to OpenAI must not hold the database.
      const made = missing.length > 0 ? await embedder.embed(missing) : [];
      if (made.length !== missing.length) throw new Error(`${doc.file}: asked for ${missing.length} vectors, got ${made.length}`);
      missing.forEach((text, i) => vectors.set(text, JSON.stringify(made[i])));
      result.embedded += missing.length;
      result.reused += doc.chunks.length - missing.length;

      // One document at a time: after a crash, finished documents stay and the rest is redone.
      await transaction(client, async () => {
        const { rows: [saved] } = await client.query<{ id: string }>(
          `insert into documents (tenant_id, file, title, status, content_hash, embedding_model)
           values ($1, $2, $3, $4, $5, $6)
           on conflict (tenant_id, file) do update
             set title = excluded.title, status = excluded.status,
                 content_hash = excluded.content_hash, embedding_model = excluded.embedding_model
           returning id`,
          [doc.tenant, doc.file, doc.title, doc.status, hash, embedder.model],
        );
        await client.query("delete from chunks where document_id = $1", [saved.id]);
        await client.query(
          `insert into chunks (document_id, tenant_id, position, section, content, embedding)
           select $1, $2, position - 1, section, content, embedding::vector
           from unnest($3::text[], $4::text[], $5::text[]) with ordinality as t (section, content, embedding, position)`,
          [saved.id, doc.tenant, doc.chunks.map((c) => c.section), doc.chunks.map((c) => c.content), doc.chunks.map((c) => vectors.get(c.content))],
        );
      });
      result.saved++;
    }
    return result;
  });
}
