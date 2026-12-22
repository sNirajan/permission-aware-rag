// Builds the corpus the app reads. Public documents: downloads each source into
// data/raw (skipped if it is already there). Company documents: reads data/originals.
// Writes both as Markdown to data/*.txt, plus data/manifest.json. The conversion of
// each file format is in extract.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extract, htmlToMarkdown, tidy } from "./extract.mjs";

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");
const RAW = path.join(DATA, "raw");
// Pinned commit, so the law does not change under the evaluation.
const LAWS = "https://raw.githubusercontent.com/justicecanada/laws-lois-xml/37bd482b1bbcff2da542853f6b14c7cf5b6f836f/eng/acts";
const OSFI = "https://www.osfi-bsif.gc.ca/en/guidance/guidance-library";
const FINTRAC = "https://fintrac-canafe.canada.ca/guidance-directives/transaction-operation";
const RETRIEVED = "2026-12-21";

const BOTH = ["northbank", "cedarline"];
const BANK = ["northbank"];
const law = (raw, slug, title, orgs) => ({
  file: `public__law__${slug}.txt`, kind: "law", title, orgs, raw: `${raw}.xml`,
  download: `${LAWS}/${raw}.xml`, url: `https://laws-lois.justice.gc.ca/eng/acts/${raw}/`,
  issuer: "Parliament of Canada", licence: "Reproduction of Federal Law Order (SI/97-5)",
});
const guidance = (raw, slug, title, url, issuer, dates) => ({
  file: `public__guidance__${slug}.txt`, kind: "guidance", title, orgs: BANK, raw: `${raw}.html`,
  download: url, url, issuer, licence: "Government of Canada terms: non-commercial reproduction with attribution", ...dates,
});

const PUBLIC = [
  law("L-2", "canada-labour-code", "Canada Labour Code", BOTH),
  law("P-8.6", "pipeda", "Personal Information Protection and Electronic Documents Act (PIPEDA)", BOTH),
  law("P-24.501", "pcmltfa", "Proceeds of Crime (Money Laundering) and Terrorist Financing Act", BANK),
  guidance("b13", "osfi-b13", "OSFI Guideline B-13: Technology and Cyber Risk Management", `${OSFI}/technology-cyber-risk-management`, "OSFI", { published: "2022-07-31" }),
  guidance("e21", "osfi-e21", "OSFI Guideline E-21: Operational Risk Management and Resilience", `${OSFI}/operational-risk-management-resilience-guideline`, "OSFI", { published: "2024-08-22" }),
  guidance("e23", "osfi-e23", "OSFI Guideline E-23: Model Risk Management (2027)", `${OSFI}/guideline-e-23-model-risk-management-2027`, "OSFI", { published: "2025-09-11", effective: "2027-05-01" }),
  guidance("lctr", "fintrac-large-cash", "FINTRAC guidance: Reporting large cash transactions", `${FINTRAC}/lctr-doie/lctr-doie-eng`, "FINTRAC", { modified: "2024-01-19" }),
  guidance("24hour", "fintrac-24-hour-rule", "FINTRAC guidance: The 24-hour rule", `${FINTRAC}/24hour/1-eng`, "FINTRAC", { modified: "2023-10-23" }),
  guidance("str", "fintrac-suspicious", "FINTRAC guidance: Reporting suspicious transactions", `${FINTRAC}/str-dod/str-dod-eng`, "FINTRAC", { modified: "2025-05-22" }),
];

function lawToText(xml) {
  // The whole Act and its schedules, without the list of past amendments.
  const body = xml.slice(xml.indexOf("<Body"), xml.indexOf("</Body>"));
  const schedules = [...xml.slice(xml.indexOf("</Body>")).matchAll(/<Schedule\b.*?<\/Schedule>/gs)].map((m) => m[0]);
  const text = [body, ...schedules].join("\n");
  return tidy(text
    .replace(/\n/g, " ")
    .replace(/<(HistoricalNote|OriginatingRef|FootnoteArea|Footnote)\b.*?<\/\1>/gs, "")
    // Headings: parts and divisions by level, then the side note of each section.
    .replace(/<Heading\b[^>]*?level="(\d)"[^>]*>(.*?)<\/Heading>/g, (_, level, inner) => `\n\n${"#".repeat(Math.min(Number(level) + 1, 5))} ${inner.replace(/<[^>]+>/g, " ").trim()}\n\n`)
    .replace(/<MarginalNote\b[^>]*>(.*?)<\/MarginalNote>/g, (_, inner) => `\n\n###### ${inner.replace(/<[^>]+>/g, "").trim()}\n\n`)
    .replace(/<\/?(Heading|ScheduleFormHeading|Section|GroupHeading)\b[^>]*>/g, "\n\n")
    .replace(/<(Subsection|Paragraph|Subparagraph|Clause|Definition|ContinuedSectionSubsection|Item|Provision)\b[^>]*>/g, "\n")
    .replace(/<\/?(Label|TitleText|Text)\b[^>]*>/g, " ")
    .replace(/<[^>]+>/g, ""))
    // Drop the blank line between a section's side note and its number.
    .replace(/\n\n\n+/g, "\n\n");
}

function htmlToText(html) {
  return htmlToMarkdown(html.slice(html.search(/<main\b/), html.indexOf("</main>")));
}

const words = (text) => text.split(/[\s|#]+/).filter(Boolean).length;

fs.mkdirSync(RAW, { recursive: true });
const manifest = [];
for (const { raw, download, ...doc } of PUBLIC) {
  const file = path.join(RAW, raw);
  if (!fs.existsSync(file)) {
    const res = await fetch(download).catch((e) => {
      throw new Error(`Cannot download ${download} (${e.cause?.code ?? e.message}). Save it by hand as data/raw/${raw}.`);
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${download}. Save it by hand as data/raw/${raw}.`);
    fs.writeFileSync(file, await res.text());
  }
  const source = fs.readFileSync(file, "utf8");
  const text = doc.kind === "law" ? lawToText(source) : htmlToText(source);
  const status = doc.kind === "law"
    ? "Law. Unofficial copy; the official version is at the address below."
    : `Regulatory guidance from ${doc.issuer}, not law. Copy of the version at the address below.`;
  const header = [`# ${doc.title}`, status, doc.url,
    doc.published && `Published ${doc.published}`, doc.modified && `Last modified ${doc.modified}`,
    doc.effective && `Effective ${doc.effective}`].filter(Boolean).join("\n");
  fs.writeFileSync(path.join(DATA, doc.file), `${header}\n\n${text}\n`);
  if (doc.kind === "law") doc.currentTo = source.match(/lims:current-date="([\d-]+)"/)?.[1];
  manifest.push({ ...doc, collection: "General", retrieved: RETRIEVED, words: words(text) });
}

// --- Company documents ---------------------------------------------------------

const COLLECTIONS = { general: "General", engineering: "Engineering", hr: "HR", finance: "Finance", operations: "Operations", restricted: "Restricted" };
const ORIGINALS = path.join(DATA, "originals");
const titleOf = (text, org) => {
  const name = org[0].toUpperCase() + org.slice(1);
  const title = text.match(/^title: (.+)$/m)?.[1] ?? text.match(/^# (?!Sheet:)(.+)$/m)?.[1] ?? text.match(/^\| (.+) \|$/m)[1];
  return title.startsWith(name) ? title : `${name}: ${title}`;
};
for (const original of fs.readdirSync(ORIGINALS).sort()) {
  const [org, collection] = original.split("__");
  const { text, pages } = await extract(original, fs.readFileSync(path.join(ORIGINALS, original)));
  const file = `${path.parse(original).name}.txt`;
  fs.writeFileSync(path.join(DATA, file), `${text.trim()}\n`);
  const field = (name) => text.match(new RegExp(`${name}[\\s:|]+([\\w-]+)`, "i"))?.[1];
  manifest.push({
    file, title: titleOf(text, org), kind: "internal", orgs: [org], collection: COLLECTIONS[collection], original: `originals/${original}`,
    status: field("status"), effective: field("effective"), pages, words: words(text), fictional: true,
  });
}

fs.writeFileSync(path.join(DATA, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.table(manifest.map(({ file, status, effective, pages, words }) => ({ file, status, effective, pages, words })));
