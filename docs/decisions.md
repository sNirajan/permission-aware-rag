# Decisions

Short notes on what we chose and why. Every step updates this file.

**Built** runs today. **Inherited** came with the original demo and was never compared with anything. **Planned** is not built.

## Built

### 1. Reading company files

- **Problem:** search needs text, and a PDF does not say what is a heading or a table.
- **Chose:** `unpdf` for PDF, `mammoth` for Word, `exceljs` for Excel, plus our own code that keeps headings and tables.
- **Over:** Docling, a Python tool with layout models. On the same 18 files both gave the same tables and the same score (19 of 20). Ours takes seconds, Docling took about 5 minutes.
- **Trade-off:** our rules suit simple layouts. Scans stop with an error, because we have no OCR.
- **Would change if:** we get scanned or complicated files.
- **What we learned:** the first version lost the rows in Word tables, so an amount was separated from its approver.

### 2. Reading public documents

- **Chose:** the XML of the laws and the web pages of the guidance.
- **Over:** their PDF versions, where we would have to guess the structure.
- **Trade-off:** our conversion breaks if a website changes.

### 3. Test documents

- **Chose:** 9 real public documents and 22 fictional ones for two companies. AI wrote the fictional ones.
- **Why:** a model cannot already know invented facts. With no documents it got 5 to 7 of 7 public questions right and 0 of 8 private ones.
- **Trade-off:** real company files are messier, and there are far more of them.

### 4. Measuring

- **Chose:** fixed questions, run three times against the real app. We record where each one fails: search, relevance check or answer.
- **Over:** trying questions by hand, or using an AI as the judge.
- **Why:** our answers are numbers, dates and names, so simple text checks work.
- **Trade-off:** the question set is small, and we wrote it ourselves.

### 5. Cutting documents into chunks

- **Problem:** the demo cut every 500 characters. A heading and its dates landed in different chunks, and the app answered with the other company's dates.
- **Chose:** one chunk per section, starting with the document title, year and headings.
- **Trade-off:** it needs documents with good headings.

| Version | Correct, of 20 |
|---|---|
| Every 500 characters, 3 chunks per question | 8 |
| By section, 3 chunks per question | 16 |
| By section, 5 chunks per question | 19 |

### 6. Relevance check

- **Problem:** the store returns similarity, where higher is better. The demo treated it as distance and threw away the best matches. The score was 0 of 20.
- **Chose:** keep matches of 0.3 or more. Unrelated questions reach about 0.29.
- **Trade-off:** it only stops nonsense. A question on a known topic with no answer still scores high.

### 7. Company switch and current documents only

- **Problem:** "How many vacation days do I get after 10 years?" mixed both companies, and old editions appeared next to new ones.
- **Chose:** the user picks a company. The search covers only that company and the public documents, and leaves out old editions and drafts.
- **Result:** the 11 other test questions went from 7 correct to 11. Old and draft text reaching the model went from 13 of 27 questions to 0.
- **Trade-off:** nobody can ask about an old edition.
- **Not security:** anyone can press the other button. Real permissions need sign-in (steps 6 and 7).

### 8. TypeScript

- **Problem:** in JavaScript a misspelled field name gives `undefined`, and nobody notices until an answer is wrong.
- **Chose:** TypeScript for the app, run directly by Node 22, with a separate type check. No build step.
- **Over:** a build step, or staying with JavaScript.
- **Trade-off:** types disappear when the app runs. They cannot check what a browser sends, so the server still does.
- **Result:** same behaviour, same scores (19 of 20 and 11 of 11). The evaluation stayed in JavaScript, so the app and its measuring tool did not change together.

### 9. Security updates for packages

- **Problem:** `npm audit` listed 15 packages with known security problems, 1 of them critical. The critical one, in Express, only matters behind a trusted proxy, which we do not use yet.
- **Chose:** updates that keep our own packages on the same major version. Now 8 are listed and none is critical.
- **Over:** `npm audit fix --force`, which would jump to a new major version of LangChain at the same time.
- **Trade-off:** the 8 that remain all come with LangChain 0.3. We remove or upgrade it in step 4b, when the search moves to Postgres.
- **Result:** same scores (19 of 20 and 11 of 11).

### 10. The model that writes answers

- **Problem:** `gpt-4o-mini` came with the demo and was never compared. OpenAI shuts it down on January 14, 2027.
- **Chose:** `gpt-6-luna` with thinking turned off. The rule was: the cheapest model that is at least as good as the old one on our own questions.
- **Over:** `gpt-6.1-terra`, a stronger model. It found no more answers, and costs about 10 times more. Thinking did not raise the scores either.
- **Trade-off:** only Terra refused the SPIKE question. We compare again after step 8.

| Model | Correct, of 20 | Said "I don't know", of 7 | Held-out, of 11 | Typical time | 1,000 answers |
|---|---|---|---|---|---|
| gpt-4o-mini | 19 | 5 | 11 | 1.2 s | $0.16 |
| **gpt-6-luna** | **19** | **6** | **11** | **0.85 s** | **$0.11** |
| gpt-6.1-terra | 19 | 7 | 11 | 1.4 s | $1.09 |

- **Learned:** the evaluation first marked a correct Terra answer as wrong, and one run secretly used the old model. We fixed both. Check the test, not only the app.

### 11. Documents and vectors in PostgreSQL (step 4b, part 1)

- **Problem:** every start pays to make the same 4,041 vectors again, and only our code stops bad data.
- **Chose:** three tables (`tenants`, `documents`, `chunks`) in PostgreSQL 17 with pgvector.
  - "Public" is a real owner. A missing owner is an error, never public text.
  - Each chunk repeats its owner, so row-level security can protect the text itself. A foreign key on both columns keeps it equal to the document's owner.
  - Search is exact, with no vector index. An index is faster on millions of rows but can miss matches.
- **Over:** a separate vector database, where permissions and text would live in two systems.
- **Repeating ingest is safe:** each document keeps a hash of its text. Same hash and same model: skipped. One changed section: one new vector.
- **Trade-off:** ingest now needs the database to be running. Search takes 42 ms instead of 23 ms in memory, out of about 850 ms for an answer.
- **Result:** the same top 5 in the same order for 40 of 40 questions. A second ingest made 0 vectors and changed 0 rows. The data survived a restart, a sudden kill and a new container.
- **Learned:** OpenAI does not return exactly the same vector for the same text each time. That is one more reason to store vectors, and to compare results, not raw numbers.
- **Not done yet:** the database user is a superuser, which skips row-level security, so step 6 needs a separate role for the app.

### 12. The app searches in PostgreSQL (step 4b, part 2)

- **Problem:** the app still made 4,041 vectors at every start, and kept its own copy of the documents in memory.
- **Chose:** one vector for each question, then one SQL query. The app checks the database when it starts, and refuses to run if it is off, empty, or filled by another embedding model.
- **When the database fails:** the user gets an error (HTTP 503), never "I don't know". "The search is broken" and "the documents do not say" are different facts. The app keeps running and recovers by itself.
- **Trade-off:** no database, no answers. Before, the app could run alone.
- **Result:** 0 vectors at start, and ready in about 1 second. Same 5 chunks in the same order for 40 of 40 questions through the running app. Same scores (19 of 20 and 11 of 11).
- **Learned:** a new test passed but could never fail, because its fake text was dropped before the check. We now break the code on purpose to see that the tests notice. They caught 5 of 5 bugs.

## The SPIKE story

> "I asked my app about SPIKE, a company that does not exist. It gave a confident answer with sources, using Northbank's vacation numbers. The search had matched the topic, not the company. I learned that a citation shows where a text came from, not that it answers the question. I made it a permanent test."

**Today:** it still fails, and the tests show it. The company switch does not fix it. It also fails the other way: with Northbank chosen, a question about Cedarline gets Northbank's number. The fix is planned for step 8, which checks that the sources support the answer.

## Inherited

- **OpenAI models:** `text-embedding-3-small` for search and `gpt-6-luna` for answers. Questions and document text go to OpenAI, which a real bank would have to approve.

## Planned

| Step | Plan | Instead of | Why |
|---|---|---|---|
| 4 | PostgreSQL with pgvector | A separate vector database | Permissions and search in one query |
| 5 | Search by meaning and exact words | Meaning only | Codes such as `CF-27` may be missed. We will measure it |
| 6 | Security rules in the database too | Checks in the app only | A forgotten filter returns nothing, not another company's data |
| 6 | Real accounts for demo users | A switch that changes the name | A shortcut would skip the security we want to show |
| 7 | Read and write permission per collection | "Admins can do everything" | Managing people is not the same as reading their documents |
| 8 | Check citations before showing an answer | Trusting the model | See the SPIKE story |
| 9 | Job table in PostgreSQL | Redis | The document and its job are saved together |
| 9 | Keep original files, PDF uploads first | Keep only text, all formats | We can process files again, and make one path reliable first |
| 11 | Trace every step | Log only the answer | To find which step failed |
| 13 | Deploy on AWS, only while it is free | Another cloud | I have used AWS before and want the practice. If it would cost money, we move |
| Later | React for the web page | One HTML file | Easier to manage as sign-in and traces are added. The current look is accepted only for now |
| If needed | Python for reading documents | TypeScript for everything | Better tools for scans and complex layouts. They would share saved data and never call each other |

**Worker crash, in three words:** a **lease** is a claim on a job that expires, so a dead worker does not hold it forever. A **retry** runs the job again. **Idempotent** means running it twice leaves the same result as once.

**Not planned:** multi-factor authentication and custom session control.

## Template

Problem. Chose. Over. Trade-off. Would change if. Scores before and after. Keep it to a few lines.
