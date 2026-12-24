// The connection to Postgres, and the migrations that create its tables.
import crypto from "node:crypto";
import fs from "node:fs";
import pg from "pg";

// `limits` is for the server, where a person is waiting. Ingest may take longer.
export function connect(url = process.env.DATABASE_URL, limits: { query_timeout?: number } = {}): pg.Pool {
  if (!url) throw new Error("DATABASE_URL is missing. See .env.example.");
  const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 5000, ...limits });
  // When Postgres stops, connections that are not in use report it here. Without this
  // line Node would end the whole app. The pool opens new connections by itself.
  pool.on("error", (error) => console.error("Lost a database connection:", error.message));
  return pool;
}

// Everything in `work` is saved together, or not at all.
export async function transaction<T>(client: pg.PoolClient, work: () => Promise<T>): Promise<T> {
  await client.query("begin");
  try {
    const result = await work();
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

// Only one process at a time may run `work`. A second one waits. Postgres frees the
// lock when the connection closes, so a crash cannot leave it locked.
export async function withLock<T>(pool: pg.Pool, name: string, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("select pg_advisory_lock(hashtext($1))", [name]);
    return await work(client);
  } finally {
    // Closes the connection instead of reusing it, which also frees the lock.
    client.release(true);
  }
}

const MIGRATIONS = new URL("../db/migrations/", import.meta.url);

// Runs the files in db/migrations that this database has not seen yet, in order.
export async function migrate(pool: pg.Pool): Promise<string[]> {
  return withLock(pool, "migrate", async (client) => {
    await client.query("create table if not exists schema_migrations (name text primary key, hash text not null, applied_at timestamptz not null default now())");
    const { rows } = await client.query<{ name: string; hash: string }>("select name, hash from schema_migrations");
    const done = new Map(rows.map((r) => [r.name, r.hash]));
    const applied: string[] = [];
    for (const name of fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
      const sql = fs.readFileSync(new URL(name, MIGRATIONS), "utf8").replace(/\r\n/g, "\n");
      const hash = crypto.createHash("sha256").update(sql).digest("hex");
      if (done.has(name)) {
        // Changing an old file would leave databases that look the same but are not.
        if (done.get(name) !== hash) throw new Error(`${name} was changed after it was applied. Add a new migration instead.`);
        continue;
      }
      await transaction(client, async () => {
        await client.query(sql);
        await client.query("insert into schema_migrations (name, hash) values ($1, $2)", [name, hash]);
      });
      applied.push(name);
    }
    return applied;
  });
}
