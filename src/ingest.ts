// Prepares the documents: reads data/*.txt, cuts them into chunks and saves them in
// index.json, which server.ts loads at startup. Run it with: npm run ingest

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Document } from 'langchain/document';
import { OpenAIEmbeddings } from '@langchain/openai';
import { MemoryVectorStore } from 'langchain/vectorstores/memory';

import { chunkMarkdown, type ChunkMetadata, type SavedChunk } from './chunk.ts';

// The fields of data/manifest.json that are used here.
type ManifestEntry = {
  file: string;
  kind: 'law' | 'guidance' | 'internal';
  title: string;
  orgs: string[];
  status?: string;
  effective?: string;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, '..', 'data');
const INDEX_JSON = path.join(__dirname, '..', 'index.json');

// 1) Load .txt files (manual, no @langchain/community - this gave me error)
const files = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.txt'));
if (files.length === 0) {
  console.error('No .txt files found in /data. Run node scripts/build-corpus.mjs first.');
  process.exit(1);
}

// 2) Cut each document into sections (see chunk.ts). The label carries what the
//    manifest knows: title, and whether it is law, guidance, old or a draft.
const manifest: ManifestEntry[] = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8'));
const KIND = { law: 'Law', guidance: 'Guidance, not law', internal: '' };
const chunks: Document<ChunkMetadata>[] = [];
for (const f of files) {
  const info = manifest.find(d => d.file === f);
  if (!info) throw new Error(`${f} is not in data/manifest.json. Run node scripts/build-corpus.mjs first.`);
  const facts = [KIND[info.kind], info.status, info.effective && `effective ${info.effective}`].filter(Boolean).join(', ');
  const text = fs.readFileSync(path.join(DATA_DIR, f), 'utf8');
  for (const { section, text: pageContent } of chunkMarkdown(text, `${info.title} (${facts})`)) {
    chunks.push(new Document({ pageContent, metadata: { source: f, section, company: info.kind === 'internal' ? info.orgs[0] : 'public', status: info.status ?? 'Current' } }));
  }
}
console.log(`Split ${files.length} document(s) into ${chunks.length} chunk(s).`);

// 3) (Optional now) Create embeddings + memory store (proves it works end-to-end)
const embeddings = new OpenAIEmbeddings({ model: 'text-embedding-3-small' });
await MemoryVectorStore.fromDocuments(chunks, embeddings);

// 4) Save a lightweight snapshot (content + metadata)
//   Note: We don’t save numeric vectors here, keeps the file small.
//   server.ts embeds the text again at every start, until step 4b stores the vectors.
const snapshot: SavedChunk[] = chunks.map(c => ({ pageContent: c.pageContent, metadata: c.metadata }));
fs.writeFileSync(INDEX_JSON, JSON.stringify(snapshot, null, 2), 'utf8');

console.log(` Snapshot saved to ${INDEX_JSON}.`);
