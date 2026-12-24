// Finds the chunks closest in meaning to a question, with one exact SQL search.
import type pg from "pg";

// Ingest and the server must use the same model: vectors from two models cannot be compared.
export const EMBEDDING_MODEL = "text-embedding-3-small";

export type FoundChunk = { source: string; section: string; content: string; similarity: number };

// The filter is part of the search, so all places go to chunks from the chosen
// company or public documents. Statuses are an allow-list: a new one stays hidden.
// This is not access control yet, because the browser sends the company.
export async function searchChunks(db: pg.Pool | pg.PoolClient, vector: number[], company: string, limit = 5): Promise<FoundChunk[]> {
  const { rows } = await db.query<FoundChunk>(
    `select d.file as source, c.section, c.content, 1 - (c.embedding <=> $1::vector) as similarity
     from chunks c join documents d on d.id = c.document_id
     where c.tenant_id in ($2, 'public') and d.status in ('Current', 'Final')
     order by c.embedding <=> $1::vector
     limit $3`,
    [JSON.stringify(vector), company, limit],
  );
  return rows;
}

// Run once when the server starts, so a missing or unusable database is found
// then, and not by the first person who asks a question.
export async function checkDocuments(db: pg.Pool): Promise<void> {
  const { rows } = await db.query<{ model: string }>("select distinct embedding_model as model from documents").catch((error) => {
    throw new Error(`Postgres is not ready (${error.code}). Start it with \`npm run db:up\`.`, { cause: error });
  });
  if (rows.length === 0) throw new Error("Postgres has no documents. Run `npm run ingest` first.");
  const other = rows.find((r) => r.model !== EMBEDDING_MODEL);
  if (other) throw new Error(`The stored vectors were made with ${other.model}, not ${EMBEDDING_MODEL}. Run \`npm run ingest\`.`);
}
