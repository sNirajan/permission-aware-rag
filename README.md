# RAG Demo Project

## Overview

This project is a Retrieval-Augmented Generation (RAG) system built with Node.js, LangChain, and OpenAI. It answers questions about company policies and Canadian rules, with citations, for two fictional organizations: a bank (Northbank) and an internet provider (Cedarline). The company documents are invented; the laws and regulator guidance are real. Not legal, financial or compliance advice.

There is no sign-in and there are no permissions yet, so do not deploy it.

## Features

* Reads PDF, Word, Excel and Markdown files, and keeps headings and tables.
* One chunk per document section, labelled with its title, status and headings.
* Company switch, and current documents only. This improves answers; it is not access control.
* Says "I don't know" when nothing relevant is found.
* Answers list the sources the model cited.
* An evaluation that measures search and answers separately. Scores are in [eval/README.md](eval/README.md).

## How It Works

1. **Ingest**: `npm run ingest` reads `data/*.txt`, splits them into sections, and saves them to `index.json` and to PostgreSQL. Unchanged documents are skipped, so running it again costs nothing.
2. **Serve**: `npm run serve` embeds the chunks into memory and starts an Express server with an `/ask` endpoint.
3. **Retrieve**: The five closest chunks from the chosen company and the public documents are kept if they are similar enough.
4. **Generate**: LLM produces an answer using only the retrieved context and cites the sources.

## Stack

* TypeScript, run directly by Node.js 22.18 or newer, with Express (server)
* LangChain (orchestration)
* OpenAI (embeddings and LLM)
* Embeddings: text-embedding-3-small
* LLM: gpt-6-luna (OpenAI)
* PostgreSQL 17 with pgvector, in Docker. It stores the documents and vectors. The app still searches in LangChain's memory store; that moves next.
* HTML/CSS frontend

## Running the Project

```bash
npm install
npm run db:up     # starts PostgreSQL in Docker and creates the tables
npm run ingest
npm run serve
```

First copy `.env.example` to `.env` and fill in your OpenAI key and a database password. Git ignores `.env`. Docker must be running.

`npm test` runs the unit tests, and `npm run test:db` tests the tables and the ingest in a separate test database.

Open `http://localhost:3000` in your browser.

## Roadmap

| Step | What | Status |
|---|---|---|
| 1-3 | Evaluation, realistic documents, search fixes | Done |
| 4 | TypeScript (done), PostgreSQL with pgvector (documents stored, search moves next) | In progress |
| 5 | Hybrid search: meaning and exact words | Planned |
| 6-7 | Sign-in, separation between companies, document permissions | Planned |
| 8 | Prompt injection defences and checked citations | Planned |
| 9-10 | PDF uploads with a background worker; update and delete | Planned |
| 11 | Tracing and a better citations view | Planned |
| 12-13 | Security and performance tests, then CI and deployment | Planned |

More detail: [architecture](docs/architecture.md), [decisions](docs/decisions.md), [threat model](docs/threat-model.md).

Future hardening, not built: multi-factor authentication (MFA), invitation-only membership and custom session revocation.

## License

MIT
