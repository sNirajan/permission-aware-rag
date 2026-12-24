# Evaluation

Measures the real app from HTTP request to answer, so every change can be compared with the one before.

```powershell
npm run eval -- my-label
npm run eval -- my-label 3 held-out.json
npm run eval:closed-book
```

The first asks 27 questions 3 times and saves `results/<label>.json`. It starts its own servers on ports 3987 to 3989 and stops them afterwards. The second uses the new questions described below. The third asks the same model the same questions with no documents.

## Answer model (2026-12-23)

The app now uses `gpt-6-luna` instead of `gpt-4o-mini`. Results: `step4a-luna` and `step4a-luna-held-out`. The comparison is in `docs/decisions.md`, section 10, and its results are the `model-*` files.

- To try another model without changing the app, set `EVAL_MODEL` and `EVAL_EFFORT` (how much it may think: `none`, `low` and so on). The run stops if a different model answers.
- `public-03` used to reject any answer containing "48 hours". The law has a 48-hour exception, so mentioning it is correct. The new check still rejects the wrong answers from step 3. The `model-gpt-6-1-terra` files were scored before this fix and show 18 of 20. With the fix it is 19.
- With no documents, Luna gets 5 to 7 of 7 public questions and 0 of 8 private ones, so the private facts are not something a model knows.
- Still failing: `multi-04`, because search does not find the text, and `none-06` (SPIKE).

## TypeScript (2026-12-23)

Only the language changed, so the scores should not: 19 of 20, 11 of 11 on `held-out.json`, and 5 of 7 refused, the same as before. Results: `step4a-typescript` and `step4a-typescript-held-out`.

## Company switch and current documents only (2026-12-22)

| | Before | After |
|---|---|---|
| Development questions correct, of 20 | 19 | 19 |
| Other questions (`held-out.json`) correct, of 11 | 7 | 11 |
| Unanswerable refused, of 7 | 5 | 5 |
| Old or draft text reached the model, of 27 | 13 | 0 |
| Text the asker may not read reached the model, of 27 | 5 | 2 |

- Each question is asked with the asker's company chosen.
- Two unanswerable questions are new, and both fail before and after. `none-06` asks about SPIKE, a company that does not exist, and gets Northbank's number. `none-07` asks about Cedarline with Northbank chosen: before, it returned Cedarline's text to a Northbank user; after, it gives Northbank's number as Cedarline's. Step 8 must fix both.
- The 2 remaining cases of forbidden text come from other collections of the same company. The switch is not a permission check.
- This change was made because of the held-out failures, so 11 of 11 is no longer a neutral result. New held-out questions are needed.
- Public documents no longer count as forbidden for Cedarline, so the "before" numbers were measured again and differ a little from the table below.

## Step 3 (2026-12-22)

| Version | Evidence found | Correct, of 20 | "I don't know", of 5 | Forbidden text reached the model, of 25 |
|---|---|---|---|---|
| Baseline v2 | 7 | 0 | 5 | 2 |
| Relevance and length checks fixed | 7 | 8 | 5 | 5 to 6 |
| One chunk per section, 3 chunks per question | 16 | 16 | 5 | 2 |
| **Same, 5 chunks per question (current)** | **19** | **19** | **5** | **3** |
| Same, 8 chunks per question | 19 | 18 | 5 | 5 |
| Current, with Docling's text instead of ours | 19 | 19 | 5 | 3 |

**New questions, not used for tuning** (`held-out.json`, run once): 7 of 11 correct, and 2 of 2 unanswerable refused.

- Three failures ask "How much can I claim for wellness?" without naming a company. The app does not know who is asking, so it mixes both companies. Sign-in fixes this (step 6).
- One failure gives the draft cost next to the final one.
- Forbidden text reached the model in 8 of 13 questions, much more than on the development set, because naming the company in a question hides the problem.

The one development question still wrong is `multi-04`, which needs a restricted memo and the law together.

While reading the answers, `public-03` turned out to pass with a wrong answer ("48 hours") that also mentioned 16 weeks. The question now rejects it, which lowered the second row from 9 to 8.

## Baseline v2 (2026-12-21, app code unchanged since commit 2184a24)

31 documents, 5,382 chunks. All 3 runs gave the same counts, except where a range is shown.

| 20 answerable questions | Still OK | Lost here |
|---|---|---|
| Passed the vagueness check | 20 | 0 |
| Evidence in top 3 (**retrieval hit rate**) | 7 | **13, not found by the search** |
| Evidence reached the model | 0 | **7, dropped by the relevance gate** |
| Answered correctly | 0 | 0 |

- Correct "I don't know" on unanswerable questions: 5/5. This proves little, because the app also says it to 19 of the 20 answerable ones.
- The other answer is wrong. `private-06` asks for Northbank's change freeze and gets Cedarline's dates.

| Of 25 questions | Returned by the search | Reached the model |
|---|---|---|
| Text the asker may not read | 5 to 6 | 2 |
| Outdated or draft text | 12 | 0 |

The gate hides most of these leaks by accident. Fixing it in step 3 will raise the right-hand column until permissions exist (steps 6 and 7). Example: `public-03` asks what the law says about group terminations, and the search returns Cedarline's restricted layoff memo to an ordinary employee.

| Correct answers | App | Same model, no documents |
|---|---|---|
| Public (7) | 0 | 5 |
| Private (8) | 0 | 0 |
| Needs two chunks (5) | 0 | 0 |

The model already knows much of the public law, so a correct public answer does not prove that retrieval worked. The private questions do, because their facts are invented.

An earlier corpus of very short company documents gave 2/20 correct and 14/20 retrieval hits. The questions changed too, so the two results are not directly comparable.

## PostgreSQL search (step 4b, part 1)

`npm run db:compare` runs all 40 questions through the search in PostgreSQL and the old in-memory search that it replaced. Measured on 2026-12-24, on a laptop, one search at a time:

| | Result |
|---|---|
| Same 5 chunks, same order | 40 of 40 |
| Largest difference in similarity | 0.0007 |
| Search in PostgreSQL | 42 ms typical, slowest 5% from 46 ms |
| Search in memory | 23 ms typical |

The small difference comes from OpenAI, not from the search: sending the same text again gives a slightly different vector for about half of the chunks. Search time is without the call to OpenAI. Part 2 repeated the comparison through the running app: again 40 of 40, and the same scores. We add a vector index only when search time becomes a real part of the answer time, which is about 850 ms today.

## Questions

`questions.json` is the **development set**: 7 public, 8 private, 5 needing two chunks, 7 unanswerable. Tune on it. `held-out.json` has 13 other questions and must never be tuned on. It grows to 25 or more.

- `asker`: who is asking, used to choose the company and to count forbidden text. The app has no sign-in yet.
- `evidence`: text a retrieved chunk must contain (line breaks and Markdown signs are ignored)
- `answer`: patterns the answer must match; `not`: a wrong fact from the other organization, an old edition or a draft

## How it works

`probe.mjs` is loaded into the server process and records the retrieved chunks and the prompt. It does not edit `src/server.ts`. If the model answers without a recorded search, the run stops. `embedding-cache.mjs` keeps vectors for the old in-memory search, and is only used by `db:compare`. `lib.mjs` holds the scoring rules.

## Limits

- One question is 5 points of the answerable score, so small differences mean little.
- The held-out questions were written by the same author as the code, after reading the documents. They are new, not independent.
- Evidence is matched strictly: a chunk that supports the answer in other words is counted as a miss.
- Answers are checked with text patterns. Read the saved answers before trusting a score.
- The questions were written by someone who had seen the documents, and most name the organization, which real users would not do.
- The permission counts are not a full security test. Authorization tests come in steps 6 and 7.
