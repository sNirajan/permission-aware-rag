// Prepares the documents: reads data/*.txt, cuts them into chunks and saves them in
// index.json, which server.ts loads at startup, and in Postgres, where the search
// moves next. Run it with: npm run ingest

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Document } from 'langchain/document';
import { OpenAIEmbeddings } from '@langchain/openai';

import { chunkMarkdown, type ChunkMetadata, type SavedChunk } from './chunk.ts';
import { connect } from './db.ts';
import { EMBEDDING_MODEL } from './search.ts';
import { saveDocuments, type StoredDocument } from './store.ts';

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
const documents: StoredDocument[] = [];
for (const f of files) {
  const info = manifest.find(d => d.file === f);
  if (!info) throw new Error(`${f} is not in data/manifest.json. Run node scripts/build-corpus.mjs first.`);
  const facts = [KIND[info.kind], info.status, info.effective && `effective ${info.effective}`].filter(Boolean).join(', ');
  const text = fs.readFileSync(path.join(DATA_DIR, f), 'utf8');
  const company = info.kind === 'internal' ? info.orgs[0] : 'public';
  const status = info.status ?? 'Current';
  const sections = chunkMarkdown(text, `${info.title} (${facts})`);
  for (const { section, text: pageContent } of sections) {
    chunks.push(new Document({ pageContent, metadata: { source: f, section, company, status } }));
  }
  documents.push({ tenant: company, file: f, title: info.title, status, chunks: sections.map(s => ({ section: s.section, content: s.text })) });
}
console.log(`Split ${files.length} document(s) into ${chunks.length} chunk(s).`);

// 3) Save the text and labels for the server, which still makes its own vectors at
//    every start. That ends when the server searches in Postgres (step 4b, part 2).
const snapshot: SavedChunk[] = chunks.map(c => ({ pageContent: c.pageContent, metadata: c.metadata }));
fs.writeFileSync(INDEX_JSON, JSON.stringify(snapshot, null, 2), 'utf8');
console.log(`Saved ${INDEX_JSON}.`);

// 4) Save everything in Postgres. Only new or changed text gets a new vector.
const embeddings = new OpenAIEmbeddings({ model: EMBEDDING_MODEL });
const pool = connect();
try {
  const r = await saveDocuments(pool, documents, { model: EMBEDDING_MODEL, embed: texts => embeddings.embedDocuments(texts) });
  console.log(`Postgres: ${r.unchanged} document(s) unchanged, ${r.saved} saved, ${r.removed} removed.`);
  console.log(`Vectors: ${r.embedded} made, ${r.reused} reused.`);
} finally {
  await pool.end();
}
