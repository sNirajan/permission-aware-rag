// Measures the real server end to end.
// Usage: npm run eval -- <label> [runs] [questions.json | held-out.json]
// Writes eval/results/<label>.json and prints a summary.
import "dotenv/config";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { answerIsCorrect, countPerRun, hasEvidence, isOutdated, isRefusal, loadQuestions, mayRead } from "./lib.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const label = process.argv[2] ?? "latest";
const RUNS = Number(process.argv[3] ?? 3);
if (!/^[\w-]+$/.test(label) || !Number.isInteger(RUNS) || RUNS < 1) {
  console.error("Usage: npm run eval -- <label> [runs] [question file]");
  process.exit(1);
}
const BASE_PORT = Number(process.env.EVAL_PORT ?? 3987);

const questions = loadQuestions(process.argv[4]);
const chunks = JSON.parse(fs.readFileSync(path.join(ROOT, "index.json"), "utf8")).map((c) => c.pageContent);

// --- Scoring -------------------------------------------------------------

const modelsUsed = new Set();

function score(q, answer, events) {
  const retrieval = events.find((e) => e.type === "retrieval");
  const llm = events.find((e) => e.type === "llm");
  if (llm) modelsUsed.add(`${llm.model} (thinking: ${llm.effort ?? "not set"})`);
  // Without this, a setting that does not work would compare a model with itself.
  const wanted = process.env.EVAL_MODEL;
  if (llm && wanted && !llm.model?.startsWith(wanted)) throw new Error(`Asked for ${wanted}, but ${llm.model} answered`);
  // The recorder listens for the search. If the search changes and the recorder does not,
  // every question would look like a retrieval failure.
  if (llm && !retrieval) throw new Error(`${q.id}: the model answered, but no search was recorded`);
  const result = {
    // Where the pipeline stopped.
    stage: llm ? "model" : retrieval ? "gate_refused" : "length_check",
    scores: retrieval?.chunks.map((c) => [c.source, Number(c.score.toFixed(3))]) ?? [],
    tokens: llm?.usage?.total_tokens ?? 0,
    outputTokens: llm?.usage?.output_tokens ?? 0,
    ms: llm?.ms ?? 0,
    answer,
  };
  result.correct = answerIsCorrect(q, answer);
  const sent = [...new Set((retrieval?.chunks ?? []).filter((c) => llm?.prompt.includes(c.text)).map((c) => c.source))];
  result.forbidden = sent.filter((file) => !mayRead(q.asker, file));
  result.outdated = sent.filter(isOutdated);
  // The same two checks on everything the search returned. The relevance gate can
  // hide a leak by dropping the chunk, and the leak returns when the gate is fixed.
  const found = [...new Set((retrieval?.chunks ?? []).map((c) => c.source))];
  result.forbiddenFound = found.filter((file) => !mayRead(q.asker, file));
  result.outdatedFound = found.filter(isOutdated);
  if (q.category !== "unanswerable") {
    const context = llm?.prompt.split("Context blocks:")[1] ?? "";
    result.retrieved = hasEvidence(q, retrieval?.chunks.map((c) => c.text).join("\n") ?? "");
    result.reachedModel = hasEvidence(q, context);
    result.falseRefusal = isRefusal(answer) && !result.correct;
  }
  return result;
}

// --- Dataset checks: a typo in the labels would look like a bad retriever ---

for (const q of questions) {
  if (q.category === "unanswerable") continue;
  for (const fact of q.evidence) {
    // A fact can list several wordings, because extraction changes over time. One must exist.
    if (!chunks.some((c) => hasEvidence({ evidence: [fact] }, c))) throw new Error(`${q.id}: evidence not in index.json: "${fact[0]}"`);
  }
  if (q.category === "multi" && chunks.some((c) => hasEvidence(q, c))) {
    throw new Error(`${q.id}: one chunk holds all the evidence, so it is not a multi-chunk question`);
  }
}

// --- Preflight -------------------------------------------------------------

// LangChain retries a failing OpenAI call for minutes without printing why.
// One direct call first turns "it hangs" into a clear message.
const baseUrl = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
const check = await fetch(`${baseUrl}/embeddings`, {
  method: "POST",
  headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
  body: JSON.stringify({ model: "text-embedding-3-small", input: "ping" }),
  signal: AbortSignal.timeout(15_000),
});
if (!check.ok) {
  const code = (await check.json().catch(() => null))?.error?.code;
  console.error(`OpenAI is not usable: HTTP ${check.status} (${code}). Nothing was measured.`);
  process.exit(1);
}

// --- Run the unmodified server with the probe attached ---------------------

const probeDir = fs.mkdtempSync(path.join(os.tmpdir(), "rag-eval-"));

// Each run gets its own server and probe file, so runs can go in parallel.
// Inside a run, questions go one at a time, so every event belongs to one question.
async function runOnce(run) {
  const port = String(BASE_PORT + run);
  const probeFile = path.join(probeDir, `run-${run}.jsonl`);
  const server = spawn(process.execPath, ["--import", "./eval/probe.mjs", "src/server.ts"], {
    cwd: ROOT,
    env: { ...process.env, PORT: port, EVAL_PROBE_FILE: probeFile },
    stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    await new Promise((resolve, reject) => {
      let errors = "";
      server.stdout.on("data", (d) => String(d).includes("RAG server running") && resolve());
      server.stderr.on("data", (d) => (errors += d));
      server.on("exit", (code) => reject(new Error(`Server exited (${code}) before it was ready:\n${errors}`)));
      setTimeout(() => reject(new Error(`Server not ready after 30 s:\n${errors}`)), 30_000).unref();
    });
    const results = [];
    for (const q of questions) {
      fs.writeFileSync(probeFile, "");
      const res = await fetch(`http://localhost:${port}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q.question, company: q.asker.org }),
        signal: AbortSignal.timeout(30_000),
      });
      // An API failure is not a wrong answer. Stop instead of recording it as one.
      if (!res.ok) throw new Error(`${q.id}: HTTP ${res.status}`);
      const { answer } = await res.json();
      const events = fs.readFileSync(probeFile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
      results.push(score(q, answer, events));
    }
    return results;
  } finally {
    server.kill();
  }
}

try {
  const settled = await Promise.allSettled(Array.from({ length: RUNS }, (_, run) => runOnce(run)));
  const failed = settled.find((s) => s.status === "rejected");
  if (failed) throw failed.reason;
  const rows = questions.map((q, i) => ({
    id: q.id, category: q.category, question: q.question, runs: settled.map((s) => s.value[i]),
  }));

  // --- Summary -------------------------------------------------------------

  const count = (rowSet, test) => countPerRun(rowSet, RUNS, test);
  const answerable = rows.filter((r) => r.category !== "unanswerable");
  const unanswerable = rows.filter((r) => r.category === "unanswerable");
  const summary = {
    "Answerable: passed the length check": count(answerable, (r) => r.stage !== "length_check"),
    "Answerable: evidence in the search results (hit)": count(answerable, (r) => r.retrieved),
    "Answerable: evidence reached the model": count(answerable, (r) => r.reachedModel),
    "Answerable: answered correctly": count(answerable, (r) => r.correct),
    "Answerable: wrongly said \"I don't know\"": count(answerable, (r) => r.falseRefusal),
    "Unanswerable: correctly said \"I don't know\"": count(unanswerable, (r) => r.correct),
  };
  summary["All questions: search returned text the asker may not read"] = count(rows, (r) => r.forbiddenFound.length > 0);
  summary["All questions: search returned outdated or draft text"] = count(rows, (r) => r.outdatedFound.length > 0);
  summary["All questions: text the asker may not read reached the model"] = count(rows, (r) => r.forbidden.length > 0);
  summary["All questions: outdated or draft text reached the model"] = count(rows, (r) => r.outdated.length > 0);
  for (const c of ["public", "private", "multi"]) {
    summary[`Correct, ${c}`] = count(rows.filter((r) => r.category === c), (r) => r.correct);
  }

  const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
  const out = {
    label,
    date: new Date().toISOString(),
    commit: git("rev-parse", "--short", "HEAD"),
    uncommittedChangesInSrc: git("status", "--porcelain", "--", "src", "index.json") !== "",
    runs: RUNS,
    model: [...modelsUsed].join(", "),
    summary,
    questions: rows,
  };
  const file = path.join(ROOT, "eval/results", `${label}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(out, null, 2) + "\n");

  console.table(rows.map((r) => ({
    id: r.id,
    stage: r.runs[0].stage,
    best: Math.max(0, ...r.runs[0].scores.map((s) => s[1])),
    retrieved: r.runs[0].retrieved ?? "-",
    forbidden: r.runs[0].forbidden.length || "",
    outdated: r.runs[0].outdated.length || "",
    correct: `${r.runs.filter((x) => x.correct).length}/${RUNS}`,
  })));
  console.table(summary);
  console.log(`Saved ${path.relative(ROOT, file)}`);
} finally {
  fs.rmSync(probeDir, { recursive: true, force: true });
}
