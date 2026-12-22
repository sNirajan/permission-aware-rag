// Turns a file into Markdown: "#" for headings and "| a | b |" for table rows.
// Every format ends up the same, so the chunker needs only one set of rules.
import path from "node:path";
import ExcelJS from "exceljs";
import mammoth from "mammoth";
import { extractTextItems, getDocumentProxy } from "unpdf";

const ENTITIES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", hellip: "…", eacute: "é", bull: "•", times: "×", ge: "≥", le: "≤", copy: "©", deg: "°" };
const decode = (s) =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n] ?? m);
export const tidy = (s) =>
  decode(s).replace(/[\u00a0\u2009\u202f]/g, " ").replace(/\u2011/g, "-").replace(/[ \t\r]+/g, " ")
    .replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

const plain = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

export function htmlToMarkdown(html) {
  return tidy(html
    .replace(/<(script|style|nav|form|svg|button)\b.*?<\/\1>/gs, "")
    .replace(/<!--.*?-->/gs, "")
    .replace(/\n/g, " ")
    .replace(/<tr\b[^>]*>(.*?)<\/tr>/g, (_, row) =>
      `\n| ${[...row.matchAll(/<t[dh]\b[^>]*>(.*?)<\/t[dh]>/g)].map((c) => plain(c[1])).join(" | ")} |`)
    .replace(/<h([1-6])\b[^>]*>(.*?)<\/h\1>/g, (_, level, text) => (plain(text) ? `\n\n${"#".repeat(level)} ${plain(text)}\n\n` : ""))
    .replace(/<li\b[^>]*>/g, "\n- ")
    .replace(/<\/?(p|div|section|ul|ol|table|dl|dt|dd|details|summary|figure)\b[^>]*>|<br\s*\/?>/g, "\n\n")
    .replace(/<[^>]+>/g, ""))
    .replace(/\n\n(?=- )/g, "\n").replace(/^- \n+/gm, "- ");
}

// --- PDF -------------------------------------------------------------------------
// A PDF stores pieces of text with a position and a size, not headings or tables.
// We rebuild them: larger text is a heading, a wide gap in a line is a new table
// cell, and a line repeated on most pages is a header or footer.

const BULLET = /^([•◦▪-]|\d+\.)$/;

// One page of text pieces -> lines of cells, from top to bottom.
function toLines(items) {
  const rows = [];
  for (const item of items.filter((i) => i.str.trim())) {
    const row = rows.find((r) => Math.abs(r.y - item.y) < 2);
    if (row) row.items.push(item);
    else rows.push({ y: item.y, items: [item] });
  }
  return rows.sort((a, b) => b.y - a.y).map(({ y, items: parts }) => {
    const cells = [];
    for (const p of parts.sort((a, b) => a.x - b.x)) {
      const last = cells.at(-1);
      const gap = last ? p.x - last.end : 0;
      if (last && (gap < p.fontSize * 1.2 || BULLET.test(last.text))) {
        last.text += (gap > p.fontSize * 0.15 && !last.text.endsWith(" ") ? " " : "") + p.str;
        last.end = p.x + p.width;
      } else cells.push({ x: p.x, end: p.x + p.width, text: p.str });
    }
    for (const c of cells) c.text = c.text.trim();
    return { y, size: Math.max(...parts.map((p) => p.fontSize)), cells };
  });
}

const words = (line) => line.cells.map((c) => c.text).join(" ");

export function pdfToMarkdown(pages) {
  const lines = pages.map(toLines);

  // Headers and footers: same place and same words, ignoring the page number.
  const place = (l) => `${Math.round(l.y)} ${words(l).replace(/\d+/g, "#")}`;
  const seen = new Map();
  for (const page of lines) for (const key of new Set(page.map(place))) seen.set(key, (seen.get(key) ?? 0) + 1);
  const repeated = (l) => pages.length > 2 && seen.get(place(l)) > pages.length / 2;
  const kept = lines.map((page) => page.filter((l) => !repeated(l)));

  // The most common size is normal text. Larger sizes are heading levels.
  const amount = new Map();
  const size = (l) => Math.round(l.size * 2) / 2;
  for (const l of kept.flat()) amount.set(size(l), (amount.get(size(l)) ?? 0) + words(l).length);
  const body = [...amount].sort((a, b) => b[1] - a[1])[0]?.[0];
  const headings = [...amount.keys()].filter((s) => s > body + 0.5).sort((a, b) => b - a);

  // The usual distance between two lines of a paragraph, measured in font sizes.
  const gaps = new Map();
  for (const page of kept) {
    page.slice(1).forEach((l, i) => {
      if (size(l) !== body || size(page[i]) !== body) return;
      const gap = Math.round(((page[i].y - l.y) / l.size) * 10) / 10;
      gaps.set(gap, (gaps.get(gap) ?? 0) + 1);
    });
  }
  const spacing = [...gaps].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1.5;

  const blocks = [];
  for (const page of kept) {
    let previous;
    for (const line of page) {
      const last = blocks.at(-1);
      // Close to the line above and the same size: the same paragraph or row.
      const continues = previous && size(previous) === size(line) && previous.y - line.y < line.size * spacing * 1.15;
      const level = headings.indexOf(size(line)) + 1;
      if (level) {
        if (continues && last?.level === level) last.text += ` ${words(line)}`;
        else blocks.push({ level, text: words(line) });
      } else if (last?.row && continues && line.cells.every((c) => last.row.some((r) => Math.abs(r.x - c.x) < 3))) {
        for (const c of line.cells) last.row.find((r) => Math.abs(r.x - c.x) < 3).text += ` ${c.text}`;
      } else if (line.cells.length > 1) {
        blocks.push({ row: line.cells });
      } else {
        const text = words(line);
        // A sentence can also continue on the next page.
        const newPage = !previous && last?.text && !last.level && /[a-z,]$/.test(last.text);
        const isItem = /^([•◦▪]|-|\d+\.) /.test(text);
        if (!isItem && last?.text && !last.level && (continues || newPage)) last.text += ` ${text}`;
        else blocks.push({ text });
      }
      previous = line;
    }
  }
  return blocks.map((b, i) => {
    if (b.level) return `\n${"#".repeat(Math.min(b.level, 6))} ${b.text}\n`;
    if (b.row) return `${blocks[i - 1]?.row ? "" : "\n"}| ${b.row.map((c) => c.text).join(" | ")} |`;
    return `\n${b.text}`;
  }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// --- One entry point -----------------------------------------------------------------

const cellText = (cell) => String(cell.text ?? "").replace(/\s+/g, " ").trim();

export async function extract(name, bytes) {
  const { text, pages } = await convert(name, bytes);
  // A scanned PDF has pictures and no text. Fail loudly instead of indexing nothing.
  if (!text.trim()) throw new Error(`${name}: no text found. A scanned file needs OCR, which we do not have.`);
  return { text: text.trim(), pages };
}

async function convert(name, bytes) {
  switch (path.extname(name)) {
    case ".pdf": {
      const { items, totalPages } = await extractTextItems(await getDocumentProxy(new Uint8Array(bytes)));
      return { text: pdfToMarkdown(items), pages: totalPages };
    }
    case ".docx": {
      const { value } = await mammoth.convertToHtml({ buffer: bytes }, { styleMap: ["p[style-name='Title'] => h1:fresh"] });
      return { text: htmlToMarkdown(value) };
    }
    case ".xlsx": {
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(bytes);
      return {
        text: book.worksheets.map((sheet) => {
          const rows = [];
          sheet.eachRow((row) => {
            const cells = [];
            row.eachCell({ includeEmpty: true }, (cell) => cells.push(cellText(cell)));
            rows.push(`| ${cells.join(" | ")} |`);
          });
          return [`# Sheet: ${sheet.name}\n`, ...rows].join("\n");
        }).join("\n\n"),
      };
    }
    case ".md":
      return { text: bytes.toString("utf8").replace(/\r\n/g, "\n") };
    default:
      throw new Error(`No text extraction for ${name}`);
  }
}
