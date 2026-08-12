import { getPool } from '../db/pool.js';
import type { Tenant } from '../config.js';

export async function getTenantByPhoneNumberId(
  phoneNumberId: string,
): Promise<Tenant | null> {
  const pool = getPool();
  const result = await pool.query<Tenant>(
    `SELECT id, business_name, business_type, whatsapp_phone_number_id,
            system_prompt_override, status, created_at
     FROM tenants WHERE whatsapp_phone_number_id = $1`,
    [phoneNumberId],
  );
  return result.rows[0] ?? null;
}

export async function getTenantById(id: string): Promise<Tenant | null> {
  const pool = getPool();
  const result = await pool.query<Tenant>(
    `SELECT id, business_name, business_type, whatsapp_phone_number_id,
            system_prompt_override, status, created_at
     FROM tenants WHERE id = $1`,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function listTenants(): Promise<Tenant[]> {
  const pool = getPool();
  const result = await pool.query<Tenant>(
    `SELECT id, business_name, business_type, whatsapp_phone_number_id,
            system_prompt_override, status, created_at
     FROM tenants ORDER BY created_at DESC`,
  );
  return result.rows;
}

export async function createTenant(data: {
  business_name: string;
  business_type: string;
  whatsapp_phone_number_id: string;
  system_prompt_override?: string;
  status?: string;
}): Promise<Tenant> {
  const pool = getPool();
  const result = await pool.query<Tenant>(
    `INSERT INTO tenants (business_name, business_type, whatsapp_phone_number_id,
                          system_prompt_override, status)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, business_name, business_type, whatsapp_phone_number_id,
               system_prompt_override, status, created_at`,
    [
      data.business_name,
      data.business_type,
      data.whatsapp_phone_number_id,
      data.system_prompt_override ?? null,
      data.status ?? 'onboarding',
    ],
  );
  return result.rows[0];
}

export async function updateTenantStatus(
  id: string,
  status: 'active' | 'paused' | 'onboarding',
): Promise<void> {
  const pool = getPool();
  await pool.query(`UPDATE tenants SET status = $1 WHERE id = $2`, [status, id]);
}

export interface DocumentSummary {
  id: string;
  filename: string;
  uploaded_at: Date;
  chunk_count: number;
}

export async function listDocuments(tenantId: string): Promise<DocumentSummary[]> {
  const pool = getPool();
  const result = await pool.query<DocumentSummary>(
    `SELECT d.id, d.filename, d.uploaded_at,
            COUNT(dc.id)::int AS chunk_count
     FROM documents d
     LEFT JOIN document_chunks dc ON dc.document_id = d.id AND dc.tenant_id = $1
     WHERE d.tenant_id = $1
     GROUP BY d.id
     ORDER BY d.uploaded_at DESC`,
    [tenantId],
  );
  return result.rows;
}

export interface ConversationSummary {
  id: string;
  customer_phone: string;
  created_at: Date;
  message_count: number;
  last_message_at: Date | null;
}

export async function listConversations(tenantId: string): Promise<ConversationSummary[]> {
  const pool = getPool();
  const result = await pool.query<ConversationSummary>(
    `SELECT c.id, c.customer_phone, c.created_at,
            COUNT(m.id)::int AS message_count,
            MAX(m.created_at) AS last_message_at
     FROM conversations c
     LEFT JOIN messages m ON m.conversation_id = c.id
     WHERE c.tenant_id = $1
     GROUP BY c.id
     ORDER BY last_message_at DESC NULLS LAST`,
    [tenantId],
  );
  return result.rows;
}

export interface MessageRecord {
  role: string;
  content: string;
  created_at: Date;
}

export async function getConversationMessages(
  conversationId: string,
  tenantId: string,
): Promise<MessageRecord[]> {
  const pool = getPool();
  const result = await pool.query<MessageRecord>(
    `SELECT m.role, m.content, m.created_at FROM messages m
     JOIN conversations c ON c.id = m.conversation_id
     WHERE m.conversation_id = $1 AND c.tenant_id = $2
     ORDER BY m.created_at ASC`,
    [conversationId, tenantId],
  );
  return result.rows;
}
