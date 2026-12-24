# Architecture

The diagram under "Target" shows what is built and what is planned. The roadmap is in the [README](../README.md#roadmap).

## Today

`ingest.ts` splits `data/*.txt` into 4,041 chunks, one per section, and saves their text in `index.json`, and their text and vectors in PostgreSQL. `server.ts` does not use PostgreSQL yet: it embeds the text into memory at startup. `POST /ask` then runs:

question + chosen company → length check → embed → top 5 chunks from that company and the public documents, current versions only → relevance check → gpt-6-luna → answer with sources

Known problems:

| Problem | Effect | Fixed in step |
|---|---|---|
| Vectors live in memory. | Every restart pays to embed everything again. The vectors are stored in PostgreSQL, but the app does not read them yet. | 4 |
| No login, rate limit or question-length limit. | Anyone who can reach the server can spend the OpenAI budget. | 6 |
| An answer can be about the wrong company and still have citations. | "Vacation after 10 years at SPIKE", a company that does not exist, gets Northbank's number. With Northbank chosen, a question about Cedarline gets Northbank's number too. | 8 |
| No permissions at all. The company switch only improves answers. | Anyone can choose either company, and restricted documents of the chosen company reach the model for everyone. | 6, 7 |
| An answer that cites two passages of one file gets only one source from the server. | The second citation has nothing to point to. | Not scheduled |

## Target

Green is built and running. Dashed grey is planned, with the step that builds it. A planned box is a design, not evidence that it works.

**1. Answering a question**

```mermaid
flowchart TB
    U[Chat page with company switch, not a permission check]:::built
    AUTHN[Authentication: who are you?<br/>Supabase Auth, step 6]:::plan
    AUTHZ[Authorization: what may you read?<br/>steps 6 and 7]:::plan
    QE[Turn the question into a vector]:::built
    VS[Vector search: chosen company and public,<br/>current versions only]:::built
    KS[Keyword search<br/>step 5]:::plan
    DB[(Today: index.json and memory)]:::built
    PG[(PostgreSQL + pgvector, step 4<br/>row-level security: steps 6 and 7)]:::plan
    FU[Fuse both rankings<br/>step 5]:::plan
    RC[Relevance check]:::built
    LLM[OpenAI writes the answer<br/>from the chunks it is given]:::built
    CV[Check the citations,<br/>or say I don't know: step 8]:::plan
    A[Answer with sources]:::built

    U --> AUTHN --> AUTHZ --> QE
    QE --> VS --> FU
    QE --> KS --> FU
    DB --- VS
    PG -.-|only permitted chunks| VS
    PG -.-|only permitted chunks| KS
    FU --> RC --> LLM --> CV --> A
    classDef built fill:#d8f0df,stroke:#2e7d4f,color:#143d26
    classDef plan fill:#f2f2f2,stroke:#777,color:#333,stroke-dasharray:5 4
```

**2. Preparing documents**

```mermaid
flowchart TB
    UP[Upload a PDF: needs write permission<br/>on the collection, step 9]:::plan
    FS[(Original files in storage<br/>step 9)]:::plan
    Q[Job queue in PostgreSQL<br/>step 9]:::plan
    W[Worker: leases, retries, no duplicates<br/>step 9]:::plan
    CMD[Today: run by hand on data/originals]:::built
    EX[Extract text, headings and tables]:::built
    CH[Cut into sections]:::built
    EM[Turn chunks into vectors]:::built
    DB[(Today: index.json and memory)]:::built
    PG[(PostgreSQL + pgvector)]:::built

    UP --> FS --> Q --> W --> EX
    CMD --> EX --> CH --> EM --> DB
    EM --> PG
    classDef built fill:#d8f0df,stroke:#2e7d4f,color:#143d26
    classDef plan fill:#f2f2f2,stroke:#777,color:#333,stroke-dasharray:5 4
```

**3. Around both**

| Part | Status |
|---|---|
| Evaluation: retrieval and answer quality | Built |
| Unit tests for extraction, chunking and checks | Built |
| Tracing of every step: search, ranking, model, citations, time and cost | Planned, step 11 |
| Isolation, adversarial and performance tests | Planned, step 12 (first isolation tests in step 6) |
| CI, deployment, backup and restore test | Planned, step 13 |

One codebase, one database, two processes (API and worker).

**Worker crash:** a worker holds a job through a **lease** that expires. If the worker dies, the lease runs out and another worker **retries** the job. Processing is **idempotent**: running a job twice leaves one set of chunks, not two. A job in the database alone does not give this.

**Uploads:** need write permission on the collection. Being an admin is not enough. The original file is kept, so it can be processed again when extraction improves. Step 9 accepts PDF only; Word and Excel stay in the test data.

**Demo users:** one click signs in to a real account with normal permissions. There is no way to switch identity without signing in.

**Tables:** `tenants`, `memberships`, `collections`, `collection_members`, `documents`, `document_grants`, `chunks` (text, vector, keyword index), `jobs`, `traces`. Every tenant-owned table has `tenant_id NOT NULL`.

**Access:** a person reads General plus the collections they are granted, inside their own organization. Restricted documents also need a grant for that document. Admins manage people and grants, but need a grant like anyone else to read content. The same check covers answers, citations and traces.

## Decisions

| Decision | Why | Cost |
|---|---|---|
| pgvector, not a separate vector database | Permissions and search run in one query, with one thing to operate | Slower than specialist stores at very large scale |
| Row-Level Security as well as application filters | A forgotten `WHERE tenant_id` returns nothing instead of leaking | Easy to misconfigure, so it needs leak tests |
| Three database roles: owner (migrations), app, and a limited worker, with `FORCE ROW LEVEL SECURITY` | Table owners bypass RLS by default, so running code must not be the owner; the worker gets only what ingestion needs | Two extra connection strings |
| Verify the Supabase token's signature on each request, with no session table | Simple and standard | A banned user keeps access until the token expires |
| PostgreSQL job table, not Redis | Document and job are saved in one transaction, and there is no extra service | Lower throughput than a dedicated queue |
| OpenAI SDK and plain SQL replace LangChain | Every step is visible, testable and explainable | We write a little more code |
| Evaluate before changing retrieval | Shows whether a change helped | 25 questions is a small sample |

## Tables

```mermaid
erDiagram
    tenants ||--o{ documents : owns
    documents ||--o{ chunks : "is cut into"
    tenants {
        text id PK "northbank, cedarline, public"
    }
    documents {
        bigint id PK
        text tenant_id FK "never empty"
        text file "unique for each tenant"
        text status "Current, Final, Draft, Superseded"
        text content_hash "unchanged: ingest skips it"
        text embedding_model "changed: new vectors"
    }
    chunks {
        bigint id PK
        bigint document_id FK "together with tenant_id"
        text tenant_id FK "must equal the document's"
        int position
        text section
        text content
        vector embedding "1,536 numbers"
    }
```

The tables are created by the numbered files in `db/migrations`. An applied file must not be edited: `npm run db:migrate` refuses it. Add a new file instead. Row-level security is not switched on yet (step 6), but a test proves these tables support it.

## Not built

MFA, invitations and custom session revocation are listed as production hardening, not built.
