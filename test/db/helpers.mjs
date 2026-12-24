// Shared by the database tests.
import "dotenv/config";
import { connect } from "../../src/db.ts";

// An empty database next to the real one, so tests never touch your documents.
export async function makeDatabase(name) {
  const url = new URL(process.env.DATABASE_URL);
  const admin = connect(url.href);
  const remove = () => admin.query(`drop database if exists ${name} with (force)`);
  await remove();
  await admin.query(`create database ${name}`);
  url.pathname = `/${name}`;
  const db = connect(url.href);
  return {
    db,
    url,
    drop: async () => {
      await db.end();
      await remove();
      await admin.end();
    },
  };
}

// A made-up vector: the same text always gives the same one.
export function vectorOf(text) {
  const seed = [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) + 1;
  return Array.from({ length: 1536 }, (_, i) => Math.sin((i + 1) * seed));
}

export const doc = (tenant, file, texts, status = "Current") => ({ tenant, file, title: file, status, chunks: texts.map((content, i) => ({ section: `S${i}`, content })) });
