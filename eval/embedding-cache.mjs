// Stores document embeddings on disk, keyed by the exact texts. The app embeds
// the whole corpus again at every start, which is slow and can hit rate limits
// when the evaluation starts three servers. Questions are never cached.
import crypto from "node:crypto";
import fs from "node:fs";
import { OpenAIEmbeddings } from "@langchain/openai";

const CACHE = new URL("./.cache/", import.meta.url);
const embed = OpenAIEmbeddings.prototype.embedDocuments;

OpenAIEmbeddings.prototype.embedDocuments = async function (texts) {
  const key = crypto.createHash("sha256").update(JSON.stringify([this.model, texts])).digest("hex");
  const file = new URL(`${key}.bin`, CACHE);
  if (fs.existsSync(file)) {
    const bytes = fs.readFileSync(file);
    const all = new Float64Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const size = all.length / texts.length;
    return texts.map((_, i) => Array.from(all.subarray(i * size, (i + 1) * size)));
  }
  const vectors = await embed.call(this, texts);
  fs.mkdirSync(CACHE, { recursive: true });
  // Write then rename, so a server starting at the same time never reads half a file.
  const partial = new URL(`${key}.${process.pid}`, CACHE);
  fs.writeFileSync(partial, Buffer.from(Float64Array.from(vectors.flat()).buffer));
  fs.renameSync(partial, file);
  return vectors;
};
