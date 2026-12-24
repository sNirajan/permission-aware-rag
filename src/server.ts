// Tiny RAG API server for the demo User Interface

import "dotenv/config"; // Loads env variables

// Node built-ins for reading files and resolving paths
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Web Server framework  + CORS helper
import express from "express";
import cors from "cors";

// Langchain pieces: embeddings (vectors), chat model, and a simple vector store
import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";
import { MemoryVectorStore } from "langchain/vectorstores/memory";

import { COMPANIES, isSearched, isTooShort, relevantDocs } from "./checks.ts";
import type { ChunkMetadata, SavedChunk } from "./chunk.ts";

// Resolves "where am I?" so we can find index.json and /public
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Snapshot created by ingest.ts
const INDEX_JSON = path.join(__dirname, "..", "index.json");

/**
 * bootstrapStore()
 * Builds the in-memory search index ONCE at server startup.
 * Reads index.json (your chunks + metadata)
 * Re-embeds them (turns text -> vectors)
 * Loads into MemoryVectorStore for fast semantic search
 *
 * Why at startup? Faster requests later. The first request
 * doesn't have to re-embed everything.
 */
async function bootstrapStore() {
  // ensures the snapshot exists, otherwise instructs user to run ingest
  if (!fs.existsSync(INDEX_JSON)) {
    throw new Error("index.json not found - run `npm run ingest` first.");
  }

  // reads the snapshot file (array of { pageContent, metadata })
  const snapshot: SavedChunk[] = JSON.parse(fs.readFileSync(INDEX_JSON, "utf8"));

  // splits snapshot into parallel arrays for the vector store API
  const texts = snapshot.map((x) => x.pageContent);
  const metadatas = snapshot.map((x) => x.metadata);

  // creates the embeddings model  (uses the OPENAI_API_KEY)
  const embeddings = new OpenAIEmbeddings({ model: "text-embedding-3-small" });

  // Builds an in memory vector index so we can do semantic search
  const store = await MemoryVectorStore.fromTexts(texts, metadatas, embeddings);
  return store;
}

/**
 * buildSystemPrompt()
 * Returns the "rules" we give to the LLM. This keeps answers
 * concise, grounded in context, and cited. It also prevents
 * hallucinations.
 */

function buildSystemPrompt() {
  return [
    "You are a concise guest assistant.",
    "Use ONLY the context blocks provided.",
    "Do not add facts not present in the context.",
    'If the answer is not in the context, say: "I don\'t know."',
    "Cite the blocks you used with [1], [2], etc.",
    "If the answer naturally contains multiple items, present them as concise bullet points.",
    "If context is ambiguous or conflicting, briefly note that and ask for clarification.",
    "Keep answers short and professional. Use a friendly, neutral tone suitable for guest communications.",
  ].join(" ");
}

/**
 * main()
 * - Boot the store once
 * - Create the chat model
 * - Start an Express server
 * - Serve the static frontend from /public
 * - Expose POST /ask for the browser to call
 */

async function main() {
  // Builds the semantic search index once
  const store = await bootstrapStore();

  // Creates the chat model for generation (low temperature = factual)
  // This model accepts a temperature only when its thinking is turned off
  const llm = new ChatOpenAI({ model: "gpt-6-luna", temperature: 0.2, modelKwargs: { reasoning_effort: "none" } });

  // Creates the web server
  const app = express();
  // Allows cross-origin requests (useful if hosting UI in different server)
  app.use(cors());

  // Parses JSON request bodies so req.body works
  app.use(express.json());

  // Serves static files from /public (index.html, CSS, client JS)
  app.use(express.static(path.join(__dirname, "..", "public"))); // serves frontend

  /**
   * POST /ask
   * Request body: { question: string, company: "northbank" | "cedarline" }
   * Response: { answer: string, sources: [{id, source}] }
   */
  app.post("/ask", async (req, res) => {
    try {
      // Validating input
      const question = String(req.body?.question || "").trim();
      if (!question) return res.status(400).json({ error: "Missing question" });

      // The browser can send anything, and types do not exist at runtime, so check it
      const company: unknown = req.body?.company;
      if (typeof company !== "string" || !COMPANIES.includes(company)) return res.status(400).json({ error: "Choose a company" });

      // Guardrail: too short to search for
      if (isTooShort(question)) {
        return res.json({
          answer:
            'Could you add a few words? For example: "How many vacation days do I get?"',
          sources: [],
        });
      }

      // Retrieving: the filter runs before the ranking, so all K places go to allowed chunks
      const K = 5; // consider the top few
      const pairs = await store.similaritySearchWithScore(question, K, (doc) =>
        isSearched(doc.metadata as ChunkMetadata, company)
      );

      // Keeps the chunks that are close enough in meaning, best first
      const results = relevantDocs(pairs);
      if (results.length === 0) {
        return res.json({
          answer: "I don't know based on the provided documents.",
          sources: [],
        });
      }

      // Debug log (keep while tuning, then remove if you want)
      console.log(
        "Pairs + scores:",
        pairs.map(([doc, score]) => ({
          source: doc.metadata?.source,
          score,
        }))
      );

      // Builds numbered context blocks for citations [1], [2], ...
      const numbered = results.map((doc, i) => {
        const src = doc.metadata?.source || "unknown";
        return `[${i + 1}] (${src})\n${doc.pageContent}`;
      });

      // Builds the prompt: system rules + user with question & context
      const system = buildSystemPrompt();
      const user = `Question: ${question}
Context blocks:
${numbered.join("\n\n")}

Requirements:
- Answer using only the context.
- If missing, say "I don't know."
- Include citations like [1], [2].
`;

      // Asks the model to generate the answer
      const response = await llm.invoke([
        { role: "system", content: system },
        { role: "user", content: user },
      ]);

      // Returns a clean JSON shape to the browser
      let answer = response.text.trim();

      // NEW: normalize rare "I don't now" typo to "I don't know"
      if (answer.startsWith("I don't now")) {
        answer = answer.replace(/^I don't now/, "I don't know");
      }

      /*
       * NEW: show ONLY the sources the model actually cited in the answer,
       * and deduplicate by filename (avoid showing faqs.txt twice).
       * - Citations look like [1], [2], [3] in the model output.
       * - We parse those indices and keep only those sources.
       *  */
      let sourcesToShow: { id: number; source: string }[] = [];
      if (!answer.startsWith("I don't know")) {
        // Builds the full list (as you had)
        const allSources = results.map((d, i) => ({
          id: i + 1,
          source: d.metadata?.source || "unknown",
        }));

        // Extracts cited indices from the answer: [1], [2], ...
        const citedIdx = new Set(
          (answer.match(/\[(\d+)\]/g) || [])
            .map((m) => Number(m.slice(1, -1)))
            .filter((n) => Number.isFinite(n))
        );

        // Keeps only cited sources; if none parsed, fall back to allSources
        const citedOnly = allSources.filter((s) => citedIdx.has(s.id));
        const base = citedOnly.length > 0 ? citedOnly : allSources;

        // Deduplicates by filename while preserving order
        const seen = new Set();
        sourcesToShow = base.filter((s) => {
          if (seen.has(s.source)) return false;
          seen.add(s.source);
          return true;
        });
      }

      // Final response
      return res.json({
        answer,
        sources: sourcesToShow, // will be [] if "I don't know"
      });
    } catch (err) {
      // If any error occurs, logs it and sends a safe error
      console.error(err);
      res.status(500).json({ error: "Server error" });
    }
  });

  // Starts the server on PORT or default 3000
  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    console.log(` RAG server running at http://localhost:${port}`);
    console.log(`Open http://localhost:${port} in your browser.`);
  });
}

// Actually runs main()
main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
