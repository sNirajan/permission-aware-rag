# Corpus

31 documents, described in `manifest.json` (organization, collection, kind, status, dates, original file, source, licence). The app reads the `.txt` files. `originals/` holds the company documents as people would really upload them.

**Not legal, financial or compliance advice.** These are copies for a software demo.

## Public documents (`public__*`): real, full length

| Kind | Document | Words | Used by |
|---|---|---|---|
| Law | Canada Labour Code | 106,383 | Both |
| Law | PIPEDA | 17,169 | Both |
| Law | Proceeds of Crime (Money Laundering) and Terrorist Financing Act | 47,741 | Northbank |
| Guidance | FINTRAC: suspicious transactions | 38,307 | Northbank |
| Guidance | FINTRAC: large cash transactions | 26,204 | Northbank |
| Guidance | FINTRAC: 24-hour rule | 18,398 | Northbank |
| Guidance | OSFI B-13, E-23, E-21 | 5,582 / 4,526 / 4,020 | Northbank |

Guidance is a regulator's expectation, not law. E-23 is published but only takes effect on 2027-05-01.

These are unofficial copies, converted to text. Laws are reproduced under the Reproduction of Federal Law Order. OSFI and FINTRAC pages are reproduced for non-commercial use, with title, author and address at the top of each file.

## Company documents (`northbank__*`, `cedarline__*`): fictional

22 documents, 11 for each organization, named `<org>__<collection>__<name>`. They were written by an AI for this project and copied from nobody. Any match with a real company is a coincidence. A real company has thousands of documents, many longer than these.

| Document | Format | Pages | Words, Northbank / Cedarline |
|---|---|---|---|
| Employee handbook 2026 | PDF | 12 | 3,409 / 3,414 |
| Employee handbook 2025 (superseded) | PDF | 12 | 3,396 / 3,401 |
| Compensation guide 2026 | PDF | 7 | 1,473 / 1,458 |
| Compensation guide 2025 (superseded) | PDF | 7 | 1,459 / 1,445 |
| Operations manual | PDF | 8 | 1,911 / 1,801 |
| Information security policy | Word | 6 | 1,579 / 1,568 |
| Travel, expense and procurement policy | Word | 5 | 1,482 / 1,475 |
| Restricted project memo, final | Word | 5 | 1,574 / 1,498 |
| Restricted project memo, draft | Word | 5 | 1,626 / 1,543 |
| Incident runbook | Markdown | no pages | 1,494 / 1,472 |
| Budget FY2027 | Excel | 3 sheets | 805 / 833 |

PDF page counts include a cover and a contents page. Words were counted in step 2; later extraction changes move them slightly.

What makes them hard on purpose:

- **Old next to new:** the 2025 and 2026 editions are nearly identical, with different numbers.
- **Draft next to final:** the project memos disagree on price, dates and jobs.
- **Two companies, same topics, different facts:** a leak shows up in the answer.
- **Tables, headers, footers and page numbers**, which a simple extractor mixes into the text. `scripts/extract.mjs` now handles them.

Cedarline is an internet provider on purpose: the Canada Labour Code covers federally regulated industries such as banks and telecoms, but not most software companies.

## Rebuild

```powershell
node scripts/make-company-docs.mjs
node scripts/build-corpus.mjs
npm run ingest
```

The first command writes `originals/` from the templates in `scripts/company-docs/` and needs Edge or Chrome. The second downloads the public documents and converts everything to text.

The laws come from a pinned version. OSFI and FINTRAC pages do not, so a fresh download can differ; delete `data/raw` to force one. `data/raw` is ignored by git.
