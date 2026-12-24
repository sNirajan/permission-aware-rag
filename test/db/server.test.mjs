// Starts the real server against a test database and a fake OpenAI, so it costs
// nothing and every request to OpenAI is counted. Usage: npm run test:db
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import http from "node:http";
import net from "node:net";
import { after, before, test } from "node:test";
import { migrate } from "../../src/db.ts";
import { EMBEDDING_MODEL } from "../../src/search.ts";
import { saveDocuments } from "../../src/store.ts";
import { doc, makeDatabase, vectorOf } from "./helpers.mjs";

const QUESTION = "How long is the vacation?";
const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));

// --- Fake OpenAI: counts the texts it turns into vectors, and keeps the prompts ---
let embedded = [];
let prompts = [];
const openai = http.createServer(async (req, res) => {
  let body = "";
  for await (const part of req) body += part;
  const { input, encoding_format, messages } = JSON.parse(body);
  res.setHeader("content-type", "application/json");
  if (req.url.endsWith("/embeddings")) {
    const texts = [input].flat();
    embedded.push(...texts);
    const encode = (v) => (encoding_format === "base64" ? Buffer.from(Float32Array.from(v).buffer).toString("base64") : v);
    return res.end(JSON.stringify({ object: "list", data: texts.map((t, index) => ({ object: "embedding", index, embedding: encode(vectorOf(t)) })), usage: { prompt_tokens: 1, total_tokens: 1 } }));
  }
  prompts.push(messages.at(-1).content);
  res.end(JSON.stringify({ id: "x", object: "chat.completion", model: "fake", choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "Answer [1]" } }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }));
});

// --- A connection to Postgres that the tests can cut ("down") or freeze ("frozen") ---
let state = "up";
const sockets = new Set();
let database;
const gate = net.createServer((client) => {
  if (state === "down") return client.destroy();
  const server = net.connect(Number(database.url.port), "127.0.0.1");
  for (const s of [client, server]) {
    sockets.add(s);
    s.on("error", () => {});
    s.on("close", () => (sockets.delete(s), client.destroy(), server.destroy()));
  }
  client.on("data", (d) => state === "up" && server.write(d));
  server.on("data", (d) => client.write(d));
});
const setState = (next) => {
  state = next;
  if (next !== "frozen") for (const s of sockets) s.destroy();
};

// Every document is about the question, and the one with the same words matches best.
const closeToQuestion = (text) => {
  const [question, own] = [vectorOf(QUESTION), vectorOf(text)];
  return text === QUESTION ? question : question.map((x, i) => x + own[i] / 2);
};

let openaiPort, gatePort, app;

async function startApp(databaseUrl) {
  const probe = net.createServer();
  const port = await listen(probe);
  await new Promise((resolve) => probe.close(resolve));
  const child = spawn(process.execPath, ["src/server.ts"], {
    env: { ...process.env, PORT: port, DATABASE_URL: databaseUrl, OPENAI_API_KEY: "not-a-real-key", OPENAI_BASE_URL: `http://127.0.0.1:${openaiPort}/v1` },
  });
  let output = "";
  const ready = new Promise((resolve) => {
    child.stdout.on("data", (d) => (output += d) && output.includes("running at") && resolve(true));
    child.stderr.on("data", (d) => (output += d));
    child.on("exit", () => resolve(false));
  });
  return {
    child,
    ready: await ready,
    output: () => output,
    ask: async (body) => {
      const res = await fetch(`http://127.0.0.1:${port}/ask`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      return { status: res.status, ...(await res.json()) };
    },
  };
}

before(async () => {
  database = await makeDatabase("rag_test_server");
  await migrate(database.db);
  await saveDocuments(database.db, [
    doc("northbank", "north.txt", [QUESTION + " north"]),
    doc("northbank", "north-old.txt", [QUESTION + " old"], "Superseded"),
    // The same words as the question, so this is the best match in the whole table.
    doc("cedarline", "cedar.txt", [QUESTION]),
    doc("public", "law.txt", [QUESTION + " law"]),
  ], { model: EMBEDDING_MODEL, embed: async (texts) => texts.map(closeToQuestion) });
  openaiPort = await listen(openai);
  gatePort = await listen(gate);
  const url = new URL(database.url);
  url.hostname = "127.0.0.1";
  url.port = gatePort;
  app = await startApp(url.href);
  assert.ok(app.ready, app.output());
});
after(async () => {
  app?.child.kill();
  openai.close();
  openai.closeAllConnections();
  setState("down");
  gate.close();
  await database?.drop();
});

test("starting the server makes no vectors", () => {
  assert.equal(embedded.length, 0);
});

test("a question makes one vector, for the question itself", async () => {
  const answer = await app.ask({ question: QUESTION, company: "cedarline" });
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.sources, [{ id: 1, source: "cedar.txt" }]);
  assert.deepEqual(embedded, [QUESTION]);
});

test("the other company's text never reaches the model, even when it matches best", async () => {
  prompts = [];
  const answer = await app.ask({ question: QUESTION, company: "northbank" });
  assert.equal(answer.status, 200);
  assert.equal(prompts.length, 1);
  assert.deepEqual(prompts[0].match(/\S+\.txt/g).sort(), ["(law.txt", "(north.txt"]);
});

test("an unknown company, or SQL instead of a company, is refused before any search", async () => {
  embedded = [];
  for (const company of ["public", "spike", "x') or true --", undefined, ["northbank"]]) {
    assert.equal((await app.ask({ question: QUESTION, company })).status, 400);
  }
  assert.equal(embedded.length, 0);
});

test("SQL in a question is only text", async () => {
  assert.equal((await app.ask({ question: "'; drop table chunks; --", company: "northbank" })).status, 200);
  assert.equal((await database.db.query("select count(*)::int as n from chunks")).rows[0].n, 4);
});

for (const outage of ["down", "frozen"]) {
  test(`database ${outage}: a clear error, no made-up answer, and it recovers by itself`, async () => {
    prompts = [];
    setState(outage);
    const during = await app.ask({ question: QUESTION, company: "cedarline" });
    assert.equal(during.status, 503);
    assert.match(during.error, /cannot be searched right now/);
    assert.equal(during.answer, undefined);
    assert.equal(prompts.length, 0); // the model was never asked
    assert.equal(app.child.exitCode, null); // the server is still running
    setState("up");
    assert.equal((await app.ask({ question: QUESTION, company: "cedarline" })).status, 200);
  });
}

test("the server refuses to start without a database, without documents, or with another model's vectors", async () => {
  const start = async (change) => {
    const url = new URL(database.url);
    change?.(url);
    const failed = await startApp(url.href);
    failed.child.kill();
    assert.equal(failed.ready, false);
    assert.ok(!failed.output().includes(url.password), "the password must not be printed");
    return failed.output();
  };
  assert.match(await start((url) => (url.port = 1)), /Postgres is not ready.*npm run db:up/);
  await database.db.query("update documents set embedding_model = 'other-model' where file = 'law.txt'");
  assert.match(await start(), /made with other-model/);
  await database.db.query("delete from documents");
  assert.match(await start(), /no documents.*npm run ingest/);
});
