import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import { runMigrations } from './migrate.js';
import { getPool, closePool } from './pool.js';
import { createTenant } from '../services/tenant.js';
import { ingestFromPath } from '../services/ingestion.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SAMPLE_TENANTS = [
  {
    business_name: 'Sunny Side Bakery',
    business_type: 'retail_shop',
    whatsapp_phone_number_id: process.env.SAMPLE_PHONE_NUMBER_ID ?? 'TEST_PHONE_ID_001',
    doc: 'retail-shop.md',
  },
  {
    business_name: 'Greenfield Academy',
    business_type: 'school',
    whatsapp_phone_number_id: process.env.SAMPLE_PHONE_NUMBER_ID_2 ?? 'TEST_PHONE_ID_002',
    doc: 'school.md',
  },
];

async function seed(): Promise<void> {
  console.log('Running migrations...');
  await runMigrations();

  const pool = getPool();

  for (const sample of SAMPLE_TENANTS) {
    const existing = await pool.query(
      `SELECT id FROM tenants WHERE whatsapp_phone_number_id = $1`,
      [sample.whatsapp_phone_number_id],
    );

    let tenantId: string;
    if (existing.rows.length > 0) {
      tenantId = existing.rows[0].id;
      console.log(`Tenant "${sample.business_name}" already exists (${tenantId})`);
    } else {
      const tenant = await createTenant({
        business_name: sample.business_name,
        business_type: sample.business_type,
        whatsapp_phone_number_id: sample.whatsapp_phone_number_id,
        status: 'active',
      });
      tenantId = tenant.id;
      console.log(`Created tenant "${sample.business_name}" (${tenantId})`);
    }

    const docPath = path.join(__dirname, '../../sample-docs', sample.doc);
    console.log(`Ingesting ${sample.doc}...`);
    const result = await ingestFromPath(tenantId, docPath);
    console.log(`  → ${result.chunkCount} chunks embedded`);
  }

  console.log('Seed complete.');
}

seed()
  .then(() => closePool())
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    closePool().finally(() => process.exit(1));
  });
