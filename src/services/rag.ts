import pgvector from 'pgvector/pg';
import { getPool } from '../db/pool.js';
import { embedText } from './embeddings.js';

export interface RetrievedChunk {
  id: string;
  content: string;
  similarity: number;
}

export async function retrieveChunks(
  tenantId: string,
  query: string,
  topK = 5,
): Promise<RetrievedChunk[]> {
  const pool = getPool();
  const queryEmbedding = await embedText(query);

  const result = await pool.query<{
    id: string;
    content: string;
    similarity: number;
  }>(
    `SELECT id, content, 1 - (embedding <=> $1) AS similarity
     FROM document_chunks
     WHERE tenant_id = $2
     ORDER BY embedding <=> $1
     LIMIT $3`,
    [pgvector.toSql(queryEmbedding), tenantId, topK],
  );

  return result.rows;
}

export function formatRetrievedContext(chunks: RetrievedChunk[]): string {
  if (chunks.length === 0) {
    return '(No relevant documents found for this business yet.)';
  }
  return chunks.map((c, i) => `[${i + 1}] ${c.content}`).join('\n\n---\n\n');
}
