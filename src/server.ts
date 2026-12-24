// Tiny RAG API server for the demo User Interface

import "dotenv/config"; // Loads env variables

// Node built-ins for resolving paths
import path from "node:path";
import { fileURLToPath } from "node:url";

// Web Server framework  + CORS helper
import express from "express";
import cors from "cors";

// Langchain pieces: embeddings (vectors) and chat model
import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";

import { COMPANIES, isTooShort, relevantDocs } from "./checks.ts";
import { connect } from "./db.ts";
import { checkDocuments, EMBEDDING_MODEL, searchChunks } from "./search.ts";

// Resolves "where am I?" so we can find /public
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
 * - Connect to Postgres
 * - Create the chat model
 * - Start an Express server
 * - Serve the static frontend from /public
 * - Expose POST /ask for the browser to call
 */

async function main() {
  // Connects to Postgres, and stops here if there is nothing to search
  const db = connect(process.env.DATABASE_URL, { query_timeout: 5000 });
  await checkDocuments(db);

  // Turns each question into a vector. The documents already have theirs.
  const embeddings = new OpenAIEmbeddings({ model: EMBEDDING_MODEL });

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

      // Retrieving: one SQL query filters and ranks, so all K places go to allowed chunks
      const K = 5; // consider the top few
      const vector = await embeddings.embedQuery(question);
      const found = await searchChunks(db, vector, company, K).catch((err) => {
        console.error("Search failed:", err);
        return null;
      });
      // "The search is broken" must not look like "the documents do not say"
      if (!found) return res.status(503).json({ error: "The documents cannot be searched right now. Try again in a minute." });

      // Keeps the chunks that are close enough in meaning, best first
      const results = relevantDocs(found.map((chunk) => [chunk, chunk.similarity]));
      if (results.length === 0) {
        return res.json({
          answer: "I don't know based on the provided documents.",
          sources: [],
        });
      }

      // Debug log (keep while tuning, then remove if you want)
      console.log(
        "Chunks + similarity:",
        found.map(({ source, similarity }) => ({ source, similarity }))
      );

      // Builds numbered context blocks for citations [1], [2], ...
      const numbered = results.map((chunk, i) => `[${i + 1}] (${chunk.source})\n${chunk.content}`);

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
        const allSources = results.map((chunk, i) => ({ id: i + 1, source: chunk.source }));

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
