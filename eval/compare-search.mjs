// Compares the search in Postgres with the search the app uses today, for every
// evaluation question, and measures how long each takes. Usage: npm run db:compare
import "dotenv/config";
import "./embedding-cache.mjs"; // so today's search does not pay for its vectors again
import fs from "node:fs";
import { OpenAIEmbeddings } from "@langchain/openai";
import { MemoryVectorStore } from "langchain/vectorstores/memory";
import { isSearched } from "../src/checks.ts";
import { connect } from "../src/db.ts";
import { searchChunks } from "../src/search.ts";
import { loadQuestions } from "./lib.mjs";

const K = 5;
const ROUNDS = 5; // for the timing
const questions = [...loadQuestions(), ...loadQuestions("held-out.json")];
const saved = JSON.parse(fs.readFileSync(new URL("../index.json", import.meta.url), "utf8"));
const embeddings = new OpenAIEmbeddings({ model: "text-embedding-3-small" });
const [memory, vectors] = await Promise.all([
  MemoryVectorStore.fromTexts(saved.map((c) => c.pageContent), saved.map((c) => c.metadata), embeddings),
  Promise.all(questions.map((q) => embeddings.embedQuery(q.question))),
]);
const db = connect();

const times = { memory: [], postgres: [] };
const timed = async (name, work) => {
  const start = performance.now();
  const result = await work();
  times[name].push(performance.now() - start);
  return result;
};

let sameOrder = 0;
let sameSet = 0;
let largestDifference = 0;
for (const [i, q] of questions.entries()) {
  const company = q.asker.org;
  let before, now;
  for (let round = 0; round < ROUNDS; round++) {
    before = await timed("memory", () => memory.similaritySearchVectorWithScore(vectors[i], K, (d) => isSearched(d.metadata, company)));
    now = await timed("postgres", () => searchChunks(db, vectors[i], company, K));
  }
  const a = before.map(([d]) => `${d.metadata.source}\n${d.pageContent}`);
  const b = now.map((c) => `${c.source}\n${c.content}`);
  const scores = new Map(before.map(([, score], j) => [a[j], score]));
  now.forEach((c, j) => scores.has(b[j]) && (largestDifference = Math.max(largestDifference, Math.abs(c.similarity - scores.get(b[j])))));
  const order = a.length === b.length && a.every((x, j) => x === b[j]);
  const set = a.length === b.length && a.every((x) => b.includes(x));
  sameOrder += order;
  sameSet += set;
  if (!order) console.log(`${q.id}: ${set ? "same chunks, other order" : "DIFFERENT chunks"}`, before.map(([, s]) => s.toFixed(5)), now.map((c) => c.similarity.toFixed(5)));
}

const at = (list, part) => `${[...list].sort((x, y) => x - y)[Math.floor(list.length * part)].toFixed(1)} ms`;
console.table({
  "Same chunks, same order": `${sameOrder} of ${questions.length}`,
  "Same chunks": `${sameSet} of ${questions.length}`,
  "Largest difference in similarity": largestDifference.toFixed(6),
  "Postgres, typical search": at(times.postgres, 0.5),
  "Postgres, slowest 5% from": at(times.postgres, 0.95),
  "In memory, typical search": at(times.memory, 0.5),
});
await db.end();
if (sameOrder !== questions.length) process.exitCode = 1;
