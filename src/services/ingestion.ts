import fs from 'fs/promises';
import path from 'path';
import mammoth from 'mammoth';
import pdfParse from 'pdf-parse';
import pgvector from 'pgvector/pg';
import { getPool } from '../db/pool.js';
import { embedTexts } from './embeddings.js';
import { config } from '../config.js';

export interface Chunk {
  content: string;
  heading?: string;
}

/** Split markdown by headings (## or ###), keeping heading with its section body. */
export function chunkByMarkdownHeadings(markdown: string): Chunk[] {
  const lines = markdown.split('\n');
  const chunks: Chunk[] = [];
  let currentHeading = 'Introduction';
  let currentLines: string[] = [];

  const flush = () => {
    const content = currentLines.join('\n').trim();
    if (content) {
      chunks.push({ content, heading: currentHeading });
    }
    currentLines = [];
  };

  for (const line of lines) {
    const headingMatch = line.match(/^#{1,3}\s+(.+)/);
    if (headingMatch) {
      flush();
      currentHeading = headingMatch[1].trim();
      currentLines.push(line);
    } else {
      currentLines.push(line);
    }
  }
  flush();

  if (chunks.length === 0 && markdown.trim()) {
    chunks.push({ content: markdown.trim(), heading: 'Document' });
  }

  return chunks;
}

export async function parseFileToMarkdown(
  buffer: Buffer,
  filename: string,
): Promise<string> {
  const ext = path.extname(filename).toLowerCase();

  switch (ext) {
    case '.md':
    case '.txt':
      return buffer.toString('utf-8');
    case '.pdf': {
      const data = await pdfParse(buffer);
      return data.text;
    }
    case '.docx': {
      const result = await mammoth.extractRawText({ buffer });
      return result.value;
    }
    default:
      throw new Error(`Unsupported file type: ${ext}. Use .md, .txt, .pdf, or .docx`);
  }
}

export async function ingestDocument(
  tenantId: string,
  filename: string,
  markdown: string,
  storagePath?: string,
): Promise<{ documentId: string; chunkCount: number }> {
  const pool = getPool();
  const chunks = chunkByMarkdownHeadings(markdown);

  if (chunks.length === 0) {
    throw new Error('Document produced no chunks — file may be empty or malformed');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Upsert document — same filename for tenant replaces old version
    const existing = await client.query<{ id: string }>(
      `SELECT id FROM documents WHERE tenant_id = $1 AND filename = $2`,
      [tenantId, filename],
    );

    let documentId: string;
    if (existing.rows.length > 0) {
      documentId = existing.rows[0].id;
      await client.query(`DELETE FROM document_chunks WHERE document_id = $1`, [documentId]);
      await client.query(
        `UPDATE documents SET raw_storage_path = $1, uploaded_at = NOW() WHERE id = $2`,
        [storagePath ?? null, documentId],
      );
    } else {
      const docResult = await client.query<{ id: string }>(
        `INSERT INTO documents (tenant_id, filename, raw_storage_path)
         VALUES ($1, $2, $3) RETURNING id`,
        [tenantId, filename, storagePath ?? null],
      );
      documentId = docResult.rows[0].id;
    }

    const texts = chunks.map((c) => c.content);
    const embeddings = await embedTexts(texts);

    for (let i = 0; i < chunks.length; i++) {
      await client.query(
        `INSERT INTO document_chunks (tenant_id, document_id, content, embedding)
         VALUES ($1, $2, $3, $4)`,
        [tenantId, documentId, chunks[i].content, pgvector.toSql(embeddings[i])],
      );
    }

    await client.query('COMMIT');
    return { documentId, chunkCount: chunks.length };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function ingestFileBuffer(
  tenantId: string,
  filename: string,
  buffer: Buffer,
): Promise<{ documentId: string; chunkCount: number }> {
  const markdown = await parseFileToMarkdown(buffer, filename);

  await fs.mkdir(config.uploadsDir, { recursive: true });
  const storagePath = path.join(config.uploadsDir, tenantId, filename);
  await fs.mkdir(path.dirname(storagePath), { recursive: true });
  await fs.writeFile(storagePath, buffer);

  return ingestDocument(tenantId, filename, markdown, storagePath);
}

export async function ingestFromPath(
  tenantId: string,
  filePath: string,
): Promise<{ documentId: string; chunkCount: number }> {
  const buffer = await fs.readFile(filePath);
  const filename = path.basename(filePath);
  return ingestFileBuffer(tenantId, filename, buffer);
}
