import pg from 'pg';
import pgvector from 'pgvector/pg';
import { config } from '../config.js';

let pool: pg.Pool | null = null;

export function getPool(): pg.Pool {
  if (!pool) {
    if (!config.databaseUrl) {
      throw new Error('DATABASE_URL is not configured');
    }
    pool = new pg.Pool({ connectionString: config.databaseUrl });
    pool.on('connect', async (client) => {
      await pgvector.registerTypes(client);
    });
  }
  return pool;
}

export async function checkDatabaseConnection(): Promise<boolean> {
  if (!config.databaseUrl) return false;
  try {
    const client = await getPool().connect();
    await client.query('SELECT 1');
    client.release();
    return true;
  } catch {
    return false;
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
