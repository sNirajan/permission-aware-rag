// Tests against a real Postgres, in a separate database that is made and removed here.
// They use made-up vectors, so they cost nothing. Usage: npm run test:db
import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { connect, migrate } from "../../src/db.ts";
import { searchChunks } from "../../src/search.ts";
import { saveDocuments } from "../../src/store.ts";

const NAME = "rag_test";
const url = new URL(process.env.DATABASE_URL);
const admin = connect(url.href);
url.pathname = `/${NAME}`;
const testUrl = url.href;
let db;

// One vector for each text, and a count of how many were made.
const embedder = (model = "model-a") => {
  const seen = [];
  return {
    model,
    seen,
    embed: async (texts) => {
      seen.push(...texts);
      return texts.map((t) => Array.from({ length: 1536 }, (_, i) => Math.sin((i + 1) * ([...t].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) + 1))));
    },
  };
};
const doc = (tenant, file, texts, status = "Current") => ({ tenant, file, title: file, status, chunks: texts.map((content, i) => ({ section: `S${i}`, content })) });
const NORTH = doc("northbank", "handbook.txt", ["north vacation", "north sick leave", "north dress code"]);
const CEDAR = doc("cedarline", "handbook.txt", ["cedar vacation", "cedar sick leave"]);
const LAW = doc("public", "law.txt", ["law vacation"]);
const ALL = [NORTH, CEDAR, LAW];

const rows = async (sql, values) => (await db.query(sql, values)).rows;
const snapshot = () => rows("select id, document_id, tenant_id, position, content, md5(embedding::text) as vector from chunks order by id");
const refused = (sql, code) => assert.rejects(db.query(sql), (e) => e.code === code || assert.fail(`${e.code}: ${e.message}`));
const NOT_NULL = "23502", FOREIGN_KEY = "23503", UNIQUE = "23505", CHECK = "23514", BAD_VECTOR = "22000";

before(async () => {
  await admin.query(`drop database if exists ${NAME} with (force)`);
  await admin.query(`create database ${NAME}`);
  db = connect(testUrl);
  assert.deepEqual(await migrate(db), ["001_documents_and_chunks.sql"]);
});
beforeEach(async () => {
  await db.query("delete from documents");
  await saveDocuments(db, ALL, embedder());
});
after(async () => {
  await db?.end();
  await admin.query(`drop database if exists ${NAME} with (force)`);
  await admin.end();
});

test("migrations run once", async () => {
  assert.deepEqual(await migrate(db), []);
});

test("a migration that changed after it was applied is refused", async () => {
  const [{ hash }] = await rows("select hash from schema_migrations");
  await db.query("update schema_migrations set hash = 'other'");
  await assert.rejects(migrate(db), /was changed after it was applied/);
  await db.query("update schema_migrations set hash = $1", [hash]);
});

// --- Bad rows ---

test("a document needs an owner that exists, and a known status", async () => {
  const add = (tenant, status) => `insert into documents (tenant_id, file, title, status, content_hash, embedding_model) values (${tenant}, 'x', 'x', '${status}', 'x', 'x')`;
  await refused(add("null", "Current"), NOT_NULL);
  await refused(add("'spike'", "Current"), FOREIGN_KEY);
  await refused(add("'northbank'", "Old"), CHECK);
});

test("a chunk cannot have another owner than its document", async () => {
  await refused("update chunks set tenant_id = 'cedarline' where tenant_id = 'northbank'", FOREIGN_KEY);
  await refused("update documents set tenant_id = 'public' where tenant_id = 'cedarline'", FOREIGN_KEY);
  await refused("insert into chunks (document_id, tenant_id, position, section, content, embedding) select document_id, 'cedarline', 99, '', 'x', embedding from chunks where tenant_id = 'northbank' limit 1", FOREIGN_KEY);
});

test("a chunk needs an owner, text, its own place and a vector of the right size", async () => {
  await refused("update chunks set tenant_id = null", NOT_NULL);
  await refused("update chunks set content = ''", CHECK);
  await refused("update chunks set position = 0", UNIQUE);
  await refused("update chunks set embedding = null", NOT_NULL);
  await refused("update chunks set embedding = '[1,2,3]'", BAD_VECTOR);
  await refused("update chunks set embedding = array_fill(0, array[1536])::vector", CHECK);
});

test("deleting a document deletes its chunks", async () => {
  await db.query("delete from documents where tenant_id = 'cedarline'");
  assert.deepEqual(await rows("select tenant_id, count(*)::int as n from chunks group by 1 order by 1"), [{ tenant_id: "northbank", n: 3 }, { tenant_id: "public", n: 1 }]);
});

// --- Repeating ingest ---

test("the same documents again: no new vectors, and every row stays as it was", async () => {
  const earlier = await snapshot();
  const e = embedder();
  assert.deepEqual(await saveDocuments(db, ALL, e), { unchanged: 3, saved: 0, removed: 0, embedded: 0, reused: 0 });
  assert.equal(e.seen.length, 0);
  assert.deepEqual(await snapshot(), earlier);
});

test("one changed section: only that section gets a new vector", async () => {
  const others = (await snapshot()).filter((c) => c.tenant_id !== "northbank");
  const e = embedder();
  const changed = doc("northbank", "handbook.txt", ["north vacation", "north sick leave, 2027", "north dress code"]);
  assert.deepEqual(await saveDocuments(db, [changed, CEDAR, LAW], e), { unchanged: 2, saved: 1, removed: 0, embedded: 1, reused: 2 });
  assert.deepEqual(e.seen, ["north sick leave, 2027"]);
  const now = await snapshot();
  assert.deepEqual(now.filter((c) => c.tenant_id === "northbank").map((c) => [c.position, c.content]), [[0, "north vacation"], [1, "north sick leave, 2027"], [2, "north dress code"]]);
  assert.deepEqual(now.filter((c) => c.tenant_id !== "northbank"), others);
});

test("a new status is saved without any new vector", async () => {
  const e = embedder();
  await saveDocuments(db, [{ ...NORTH, status: "Superseded" }, CEDAR, LAW], e);
  assert.equal(e.seen.length, 0);
  assert.deepEqual(await rows("select status from documents where tenant_id = 'northbank'"), [{ status: "Superseded" }]);
});

test("another embedding model: everything gets a new vector", async () => {
  const e = embedder("model-b");
  assert.equal((await saveDocuments(db, ALL, e)).embedded, 6);
  assert.deepEqual(await rows("select distinct embedding_model as m from documents"), [{ m: "model-b" }]);
});

test("a document that is no longer listed is removed, but an empty list is refused", async () => {
  assert.equal((await saveDocuments(db, [NORTH, LAW], embedder())).removed, 1);
  assert.equal((await rows("select 1 from chunks where tenant_id = 'cedarline'")).length, 0);
  await assert.rejects(saveDocuments(db, [], embedder()), /Refusing to empty/);
  assert.equal((await snapshot()).length, 4);
});

test("a failure in the middle keeps the old version of that document", async () => {
  const earlier = await snapshot();
  const changed = doc("northbank", "handbook.txt", ["north new text", "north vacation"]);
  const broken = { model: "model-a", embed: async (texts) => texts.map(() => [1, 2, 3]) };
  await assert.rejects(saveDocuments(db, [changed, CEDAR, LAW], broken), /expected 1536 dimensions/);
  assert.deepEqual(await snapshot(), earlier);
  // The next run finishes the job.
  assert.equal((await saveDocuments(db, [changed, CEDAR, LAW], embedder())).saved, 1);
});

test("two ingests at the same time do the work once", async () => {
  await db.query("delete from documents");
  const [a, b] = [embedder(), embedder()];
  await Promise.all([saveDocuments(db, ALL, a), saveDocuments(db, ALL, b)]);
  assert.equal(a.seen.length + b.seen.length, 6);
  assert.equal((await snapshot()).length, 6);
});

// --- Search ---

test("search returns the chosen company and public documents, never drafts or old editions", async () => {
  await saveDocuments(db, [NORTH, CEDAR, LAW, doc("northbank", "old.txt", ["north old"], "Superseded"), doc("northbank", "draft.txt", ["north draft"], "Draft")], embedder());
  const [v] = await embedder().embed(["cedar vacation"]);
  const found = await searchChunks(db, v, "northbank", 100);
  assert.deepEqual(found.map((c) => c.content).sort(), ["law vacation", "north dress code", "north sick leave", "north vacation"]);
  const [best] = await searchChunks(db, v, "cedarline", 1);
  assert.equal(best.content, "cedar vacation");
  assert.ok(Math.abs(best.similarity - 1) < 1e-6, `similarity ${best.similarity}`);
});

// --- Ready for step 6: the schema works with row-level security, for a role that is
// not the owner. All of this is rolled back, so nothing is switched on yet.

test("the schema supports row-level security without changes", async () => {
  const client = await db.connect();
  try {
    await client.query("begin");
    await client.query(`create role rls_probe nologin;
      grant select on documents, chunks to rls_probe;
      alter table documents enable row level security; alter table documents force row level security;
      alter table chunks enable row level security; alter table chunks force row level security;
      create policy own on documents for select using (tenant_id in ('public', current_setting('app.tenant', true)));
      create policy own on chunks for select using (tenant_id in ('public', current_setting('app.tenant', true)));
      set local role rls_probe;`);
    const tenants = async () => (await client.query("select distinct tenant_id as t from chunks order by 1")).rows.map((r) => r.t);
    assert.deepEqual(await tenants(), ["public"]); // no tenant set: only public
    await client.query("set local app.tenant = 'northbank'");
    assert.deepEqual(await tenants(), ["northbank", "public"]); // no WHERE clause, still filtered
    const [v] = await embedder().embed(["cedar vacation"]);
    assert.ok((await searchChunks(client, v, "cedarline", 100)).every((c) => !c.content.startsWith("cedar")));
  } finally {
    await client.query("rollback");
    client.release();
  }
});
