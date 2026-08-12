/**
 * Static analysis check: queries touching tenant-scoped tables must include tenant_id filter.
 * Run via: npm test (included in test suite)
 */
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const TENANT_SCOPED_TABLES = ['document_chunks', 'conversations'];
const SRC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../services');

const ALLOWED_WITHOUT_TENANT_FILTER = [
  // INSERT statements include tenant_id in values, not WHERE
  /INSERT INTO document_chunks/i,
  /INSERT INTO conversations/i,
  // DELETE by document_id during re-ingestion (document already tenant-scoped)
  /DELETE FROM document_chunks WHERE document_id/i,
  // Join-based message queries filter via conversations.tenant_id
  /JOIN conversations c ON/i,
];

export interface Violation {
  file: string;
  line: number;
  query: string;
  table: string;
}

export async function checkTenantFilters(): Promise<Violation[]> {
  const violations: Violation[] = [];
  const files = await fs.readdir(SRC_DIR);

  for (const file of files) {
    if (!file.endsWith('.ts')) continue;
    const content = await fs.readFile(path.join(SRC_DIR, file), 'utf-8');
    const lines = content.split('\n');

    let inQuery = false;
    let queryLines: string[] = [];
    let queryStartLine = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (line.includes('pool.query') || line.includes('client.query')) {
        inQuery = true;
        queryLines = [line];
        queryStartLine = i + 1;
        continue;
      }

      if (inQuery) {
        queryLines.push(line);
        if (line.includes(');') || line.includes('`,')) {
          inQuery = false;
          const query = queryLines.join('\n');

          for (const table of TENANT_SCOPED_TABLES) {
            const referencesTable = new RegExp(`\\bFROM ${table}\\b|\\bJOIN ${table}\\b`, 'i').test(
              query,
            );
            if (!referencesTable) continue;

            const hasTenantFilter = /tenant_id\s*=/i.test(query);
            const isAllowed = ALLOWED_WITHOUT_TENANT_FILTER.some((p) => p.test(query));

            if (!hasTenantFilter && !isAllowed) {
              violations.push({
                file,
                line: queryStartLine,
                query: query.slice(0, 200),
                table,
              });
            }
          }
        }
      }
    }
  }

  return violations;
}
