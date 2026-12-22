// Run with: npm test. Needs no network and no API key.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import ExcelJS from "exceljs";
import { extract, pdfToMarkdown } from "../scripts/extract.mjs";
import { isSearched, isTooShort, relevantDocs } from "../src/checks.mjs";
import { chunkMarkdown } from "../src/chunk.mjs";

const original = (name) => extract(name, fs.readFileSync(new URL(`../data/originals/${name}`, import.meta.url)));

test("relevance: keeps close matches, drops unrelated ones", () => {
  assert.deepEqual(relevantDocs([["best", 0.83], ["ok", 0.41], ["junk", 0.12]]), ["best", "ok"]);
  assert.deepEqual(relevantDocs([["junk", 0.2]]), []);
});

test("search scope: chosen company and public documents, current versions only", () => {
  const current = { status: "Current" };
  assert.equal(isSearched({ company: "northbank", ...current }, "northbank"), true);
  assert.equal(isSearched({ company: "public", ...current }, "northbank"), true);
  assert.equal(isSearched({ company: "northbank", status: "Final" }, "northbank"), true);
  assert.equal(isSearched({ company: "cedarline", ...current }, "northbank"), false);
  assert.equal(isSearched({ company: "northbank", status: "Superseded" }, "northbank"), false);
  assert.equal(isSearched({ company: "northbank", status: "Draft" }, "northbank"), false);
});

test("length check: accepts 'it' and 'there' in a full question", () => {
  for (const q of ["Is there a dress code?", "Can I carry it over to next year?"]) assert.equal(isTooShort(q), false);
  for (const q of ["", "hi", "  what?  "]) assert.equal(isTooShort(q), true);
});

test("chunks: a section keeps its heading path and the document label", () => {
  const [chunk] = chunkMarkdown("# Runbook\n## 11. Change freeze\nNo changes after November 20.", "Northbank: Runbook (Current)");
  assert.equal(chunk.text, "Northbank: Runbook (Current) > 11. Change freeze\nNo changes after November 20.");
});

test("chunks: a long table is cut between rows and repeats its header", () => {
  const rows = Array.from({ length: 40 }, (_, i) => `| item ${i} | value ${i} |`);
  const chunks = chunkMarkdown(`# Prices\n| Name | Price |\n${rows.join("\n")}`, "Doc", 300);
  assert.ok(chunks.length > 1);
  for (const { text } of chunks) assert.match(text, /\| Name \| Price \|/);
  for (const row of rows) assert.equal(chunks.filter(({ text }) => text.includes(row)).length, 1);
});

test("chunks: no text is lost and none is far over the limit", () => {
  const sentence = "Employees must follow this rule. ";
  const chunks = chunkMarkdown(`# A\n${sentence.repeat(200)}`, "Doc", 500);
  assert.equal(chunks.map((c) => c.text).join(" ").match(/Employees must/g).length, 200);
  assert.ok(chunks.every((c) => c.text.length < 600));
});

test("chunks: a table of contents is left out", () => {
  assert.equal(chunkMarkdown("# Contents\n1. First\n2. Second", "Doc").length, 0);
});

test("Word: table cells stay in their row", async () => {
  const { text } = await original("northbank__general__finance-and-procurement-policy.docx");
  assert.match(text, /\| \$500\.01 to \$5,000 \| Manager \|/);
});

test("PDF: tables keep rows, headings are marked, headers and footers are gone", async () => {
  const { text, pages } = await original("northbank__general__employee-handbook-2026.pdf");
  assert.equal(pages, 12);
  assert.match(text, /^\| Less than 5 \| 17 \|$/m);
  assert.match(text, /^### 5\.1 Annual vacation$/m);
  assert.doesNotMatch(text, /Page \d+ of \d+/);
});

test("PDF: a page without text fails instead of being indexed as empty", async () => {
  assert.equal(pdfToMarkdown([[]]), "");
  await assert.rejects(extract("scan.md", Buffer.from("  ")), /needs OCR/);
});

test("Excel: a formula gives its result", async () => {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Budget");
  sheet.addRow([1, 2]);
  sheet.getCell("C1").value = { formula: "A1+B1", result: 3 };
  const { text } = await extract("budget.xlsx", Buffer.from(await book.xlsx.writeBuffer()));
  assert.match(text, /\| 1 \| 2 \| 3 \|/);
});
