// Loaded into the server process with `node --import`. It records what the
// pipeline does, without changing what it does or editing src/server.mjs:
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

const invoke = ChatOpenAI.prototype.invoke;
ChatOpenAI.prototype.invoke = async function (messages, ...rest) {
  const response = await invoke.call(this, messages, ...rest);
  record({
    type: "llm",
    prompt: messages.at(-1).content,
    usage: response.usage_metadata ?? null,
  });
  return response;
};
