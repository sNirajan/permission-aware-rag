// Loaded into the server process with `node --import`. It records what the
// pipeline does, without changing what it does or editing src/server.ts:
// which chunks were retrieved (with scores), and what was sent to the model.
// The write is synchronous so an event is on disk before the HTTP response.
import "./embedding-cache.mjs";
import fs from "node:fs";
import { ChatOpenAI } from "@langchain/openai";
import { MemoryVectorStore } from "langchain/vectorstores/memory";

const record = (event) =>
  fs.appendFileSync(process.env.EVAL_PROBE_FILE, JSON.stringify(event) + "\n");

const search = MemoryVectorStore.prototype.similaritySearchVectorWithScore;
MemoryVectorStore.prototype.similaritySearchVectorWithScore = async function (...args) {
  const pairs = await search.apply(this, args);
  record({
    type: "retrieval",
    chunks: pairs.map(([doc, score]) => ({ source: doc.metadata.source, score, text: doc.pageContent })),
  });
  return pairs;
};

// To compare answer models, EVAL_MODEL replaces the app's model, and EVAL_EFFORT says how
// much a newer model may think first. Without them the app is measured as it is.
const { EVAL_MODEL, EVAL_EFFORT } = process.env;

const invoke = ChatOpenAI.prototype.invoke;
ChatOpenAI.prototype.invoke = async function (messages, ...rest) {
  const settings = this.completions; // the inner object that sends the request
  if (EVAL_MODEL) settings.model = EVAL_MODEL;
  if (EVAL_EFFORT) settings.modelKwargs = { ...settings.modelKwargs, reasoning_effort: EVAL_EFFORT };
  // Newer models accept a temperature only when thinking is off.
  if (EVAL_EFFORT && EVAL_EFFORT !== "none") settings.temperature = undefined;
  const start = performance.now();
  const response = await invoke.call(this, messages, ...rest);
  record({
    type: "llm",
    prompt: messages.at(-1).content,
    usage: response.usage_metadata ?? null,
    ms: Math.round(performance.now() - start),
    model: response.response_metadata.model_name,
    effort: settings.modelKwargs?.reasoning_effort ?? null,
  });
  return response;
};
