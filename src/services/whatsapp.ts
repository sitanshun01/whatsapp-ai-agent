import { config } from '../config.js';
import type { Tenant } from '../config.js';

const WHATSAPP_API_BASE = 'https://graph.facebook.com/v21.0';

export async function sendWhatsAppMessage(
  phoneNumberId: string,
  to: string,
  text: string,
): Promise<void> {
  if (!config.whatsappToken) {
    console.warn('[WhatsApp] WHATSAPP_TOKEN not set — skipping send:', text);
    return;
  }

  const url = `${WHATSAPP_API_BASE}/${phoneNumberId}/messages`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.whatsappToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body: text },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`WhatsApp API error ${response.status}: ${body}`);
  }
}

export interface WhatsAppWebhookMessage {
  from: string;
  id: string;
  timestamp: string;
  type: string;
  text?: { body: string };
}

export interface WhatsAppWebhookEntry {
  changes: Array<{
    value: {
      metadata: { phone_number_id: string };
      messages?: WhatsAppWebhookMessage[];
    };
  }>;
}

export function extractIncomingMessages(body: {
  entry?: WhatsAppWebhookEntry[];
}): Array<{ phoneNumberId: string; from: string; text: string; messageId: string }> {
  const results: Array<{ phoneNumberId: string; from: string; text: string; messageId: string }> =
    [];

  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const phoneNumberId = change.value.metadata?.phone_number_id;
      for (const msg of change.value.messages ?? []) {
        if (msg.type === 'text' && msg.text?.body && phoneNumberId) {
          results.push({
            phoneNumberId,
            from: msg.from,
            text: msg.text.body,
            messageId: msg.id,
          });
        }
      }
    }
  }

  return results;
}

export async function handleIncomingMessage(
  phoneNumberId: string,
  from: string,
  text: string,
  tenant: Tenant,
  generateReply: (tenant: Tenant, from: string, text: string) => Promise<string>,
): Promise<void> {
  const reply = await generateReply(tenant, from, text);
  await sendWhatsAppMessage(phoneNumberId, from, reply);
}
