// Dataset loading and scoring, shared by run.mjs and closed-book.mjs.
import fs from "node:fs";

const read = (file) => JSON.parse(fs.readFileSync(new URL(file, import.meta.url), "utf8"));
const documents = new Map(read("../data/manifest.json").map((d) => [d.file, d]));

export const loadQuestions = (file = "questions.json") => read(`./${file}`);

// Compare words only. Line breaks and Markdown signs depend on how the text was
// extracted, and the same labels must work before and after that changes.
const flat = (s) => s.replace(/[\s|#*]+/g, " ").trim();

// `evidence` is a list of facts the answer needs. Each fact lists the snippets
// that would supply it, because some facts appear in more than one place.
export const hasEvidence = (q, text) => q.evidence.every((fact) => fact.some((s) => flat(text).includes(flat(s))));

export const isRefusal = (answer) => /I don[’']t know/i.test(answer);

// `answer` patterns must all match. `not` lists wrong facts: from the other
// organization, an outdated edition or a draft.
export function answerIsCorrect(q, answer) {
  if (q.category === "unanswerable") return isRefusal(answer);
  const matches = (pattern) => new RegExp(pattern, "i").test(answer);
  return q.answer.every(matches) && !(q.not && matches(q.not));
}

// The access rule the finished system must enforce: public documents, and from the
// asker's own organization General plus the asker's collections. Today the app only
// filters by the chosen company, which is not a permission check.
export function mayRead(asker, file) {
  const doc = documents.get(file);
  if (!doc) throw new Error(`${file} is not in data/manifest.json`);
  if (doc.kind !== "internal") return true;
  return doc.orgs.includes(asker.org) && ["General", ...asker.collections].includes(doc.collection);
}

export const isOutdated = (file) => ["Superseded", "Draft"].includes(documents.get(file).status);

// Count per run, then show the lowest and highest run, so noise is visible.
export function countPerRun(rows, runs, test) {
  const perRun = Array.from({ length: runs }, (_, r) => rows.filter((row) => test(row.runs[r])).length);
  const [lo, hi] = [Math.min(...perRun), Math.max(...perRun)];
  return `${lo === hi ? lo : `${lo}-${hi}`}/${rows.length}`;
}
