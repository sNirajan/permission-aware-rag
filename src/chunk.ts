// Cuts a Markdown document into chunks, one per section. Every chunk starts with
// the document title, its status and the headings above it, so a chunk still
// makes sense, and can be found, on its own.

const MAX = 1200; // characters of section text in one chunk, without the heading line

// section: the heading right above the text. text: what is searched and sent to the model.
type Chunk = { section: string; text: string };

// One entry in index.json: ingest.ts writes it and server.ts reads it.
export type ChunkMetadata = { source: string; section: string; company: string; status: string };
export type SavedChunk = { pageContent: string; metadata: ChunkMetadata };

// Splits a long section between paragraphs or lines, never inside a table row.
// A table that continues in the next chunk gets its header row again.
function splitLong(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const parts: string[] = [];
  let current = "";
  let tableHeader = "";
  let inTable = false;
  const flush = () => {
    if (current.trim()) parts.push(current.trim());
    current = "";
  };
  for (const line of text.split("\n")) {
    const isRow = line.startsWith("|");
    if (isRow && !inTable) tableHeader = line;
    const continuesTable = isRow && inTable;
    inTable = isRow;
    if (current.length + line.length + 1 > max && current.trim()) {
      flush();
      if (continuesTable) current = `${tableHeader}\n`;
    }
    // A single line that is still too long is cut at the ends of sentences.
    if (line.length > max) {
      for (const sentence of line.match(/[^.;]+(?:[.;]+\s*|$)/g) ?? [line]) {
        if (current.length + sentence.length > max) flush();
        current += sentence;
      }
      current += "\n";
    } else current += `${line}\n`;
  }
  flush();
  return parts;
}

// label: what the reader must know about the whole document, such as
// "Northbank: Employee Handbook 2025 (Superseded, effective 2025-01-01)".
export function chunkMarkdown(
  markdown: string,
  label: string,
  max = MAX,
): Chunk[] {
  const chunks: Chunk[] = [];
  const path: string[] = []; // the open headings, by level
  let lines: string[] = [];
  const close = () => {
    const text = lines
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    lines = [];
    // The label already holds the title, so do not repeat it.
    const headings = path.filter((h) => h && !label.includes(h));
    if (!text || /^(table of )?contents$/i.test(headings.at(-1) ?? "")) return;
    for (const part of splitLong(text, max)) {
      chunks.push({
        section: headings.at(-1) ?? "",
        text: `${[label, ...headings].join(" > ")}\n${part}`,
      });
    }
  };
  for (const line of markdown.split("\n")) {
    const heading = line.match(/^(#{1,6}) (.+)/);
    if (!heading) {
      lines.push(line);
      continue;
    }
    close();
    path.length = heading[1].length - 1;
    path.push(heading[2].trim());
  }
  close();
  return chunks;
}
