// Finds the chunks closest in meaning to a question, with one exact SQL search.
import type pg from "pg";

export type FoundChunk = { source: string; section: string; content: string; similarity: number };

// The filter is part of the search, so all places go to chunks from the chosen
// company or public documents. Statuses are an allow-list: a new one stays hidden.
// This is not access control yet, because the browser sends the company.
export async function searchChunks(db: pg.Pool | pg.PoolClient, vector: number[], company: string, limit = 5): Promise<FoundChunk[]> {
  const { rows } = await db.query<FoundChunk>(
    `select d.file as source, c.section, c.content, 1 - (c.embedding <=> $1::vector) as similarity
     from chunks c join documents d on d.id = c.document_id
     where c.tenant_id in ($2, 'public') and d.status in ('Current', 'Final')
     order by c.embedding <=> $1::vector
     limit $3`,
    [JSON.stringify(vector), company, limit],
  );
  return rows;
}
