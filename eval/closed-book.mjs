// Asks the same model the same questions with no documents. Whatever it gets
// right here, it did not need retrieval for. Usage: npm run eval:closed-book
import "dotenv/config";
import fs from "node:fs";
import { ChatOpenAI } from "@langchain/openai";
import { answerIsCorrect, countPerRun, isRefusal, loadQuestions } from "./lib.mjs";

const RUNS = 3;
// Same model and settings as src/server.ts. Few retries, so failures show quickly.
const llm = new ChatOpenAI({ model: "gpt-6-luna", temperature: 0.2, modelKwargs: { reasoning_effort: "none" }, maxRetries: 2, maxConcurrency: 10 });
const system = 'You are a concise assistant. Answer from what you know. If you do not know, say: "I don\'t know."';

const rows = await Promise.all(loadQuestions().map(async ({ id, category, question, ...q }) => {
  const runs = await Promise.all(Array.from({ length: RUNS }, async () => {
    const { content } = await llm.invoke([{ role: "system", content: system }, { role: "user", content: question }]);
    return { answer: content, correct: answerIsCorrect({ category, ...q }, content), refused: isRefusal(content) };
  }));
  return { id, category, question, runs };
}));

const summary = {};
for (const category of ["public", "private", "multi", "unanswerable"]) {
  summary[`Correct, ${category}`] = countPerRun(rows.filter((r) => r.category === category), RUNS, (r) => r.correct);
}
const file = new URL("./results/closed-book.json", import.meta.url);
fs.writeFileSync(file, JSON.stringify({ date: new Date().toISOString(), runs: RUNS, summary, questions: rows }, null, 2) + "\n");
console.table(summary);
