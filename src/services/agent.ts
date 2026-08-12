import { GoogleGenAI, type Content } from '@google/genai';
import { config } from '../config.js';
import { getPool } from '../db/pool.js';
import type { Tenant } from '../config.js';
import { buildSystemPrompt } from '../prompts/templates.js';
import { retrieveChunks, formatRetrievedContext } from './rag.js';

let gemini: GoogleGenAI | null = null;

function getGemini(): GoogleGenAI {
  if (!gemini) {
    if (!config.geminiApiKey) {
      throw new Error('GEMINI_API_KEY is required');
    }
    gemini = new GoogleGenAI({ apiKey: config.geminiApiKey });
  }
  return gemini;
}

interface MessageRow {
  role: string;
  content: string;
}

export async function getOrCreateConversation(
  tenantId: string,
  customerPhone: string,
): Promise<string> {
  const pool = getPool();
  const existing = await pool.query<{ id: string }>(
    `SELECT id FROM conversations WHERE tenant_id = $1 AND customer_phone = $2`,
    [tenantId, customerPhone],
  );

  if (existing.rows.length > 0) {
    return existing.rows[0].id;
  }

  const result = await pool.query<{ id: string }>(
    `INSERT INTO conversations (tenant_id, customer_phone) VALUES ($1, $2) RETURNING id`,
    [tenantId, customerPhone],
  );
  return result.rows[0].id;
}

export async function getRecentMessages(
  conversationId: string,
  tenantId: string,
  limit = 10,
): Promise<MessageRow[]> {
  const pool = getPool();
  const result = await pool.query<MessageRow>(
    `SELECT m.role, m.content FROM messages m
     JOIN conversations c ON c.id = m.conversation_id
     WHERE m.conversation_id = $1 AND c.tenant_id = $2
     ORDER BY m.created_at DESC LIMIT $3`,
    [conversationId, tenantId, limit],
  );
  return result.rows.reverse();
}

export async function saveMessage(
  conversationId: string,
  role: 'customer' | 'agent',
  content: string,
): Promise<void> {
  const pool = getPool();
  await pool.query(
    `INSERT INTO messages (conversation_id, role, content) VALUES ($1, $2, $3)`,
    [conversationId, role, content],
  );
}

export async function logUsage(
  tenantId: string,
  inputTokens: number,
  outputTokens: number,
): Promise<void> {
  const pool = getPool();
  await pool.query(
    `INSERT INTO usage_log (tenant_id, input_tokens, output_tokens) VALUES ($1, $2, $3)`,
    [tenantId, inputTokens, outputTokens],
  );
}

export async function generateReply(
  tenant: Tenant,
  customerPhone: string,
  userMessage: string,
): Promise<string> {
  const conversationId = await getOrCreateConversation(tenant.id, customerPhone);
  await saveMessage(conversationId, 'customer', userMessage);

  const chunks = await retrieveChunks(tenant.id, userMessage);
  const retrievedContext = formatRetrievedContext(chunks);
  const systemPrompt = buildSystemPrompt(
    tenant.business_type,
    tenant.business_name,
    retrievedContext,
    tenant.system_prompt_override,
  );

  const history = await getRecentMessages(conversationId, tenant.id, 10);
  const contents: Content[] = history.map((m) => ({
    role: m.role === 'customer' ? 'user' : 'model',
    parts: [{ text: m.content }],
  }));

  const client = getGemini();
  const response = await client.models.generateContent({
    model: config.geminiModel,
    contents,
    config: {
      systemInstruction: systemPrompt,
      maxOutputTokens: 1024,
    },
  });

  const reply = response.text?.trim() || 'Sorry, I could not generate a reply.';

  await saveMessage(conversationId, 'agent', reply);
  await logUsage(
    tenant.id,
    response.usageMetadata?.promptTokenCount ?? 0,
    response.usageMetadata?.candidatesTokenCount ?? 0,
  );

  return reply;
}
