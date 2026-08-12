import type { FastifyInstance } from 'fastify';
import { config } from '../config.js';
import { generateReply } from '../services/agent.js';
import { getTenantByPhoneNumberId } from '../services/tenant.js';
import { extractIncomingMessages } from '../services/whatsapp.js';
import { sendWhatsAppMessage } from '../services/whatsapp.js';

export async function webhookRoutes(app: FastifyInstance): Promise<void> {
  // Meta webhook verification (GET)
  app.get('/webhook/whatsapp', async (request, reply) => {
    const query = request.query as {
      'hub.mode'?: string;
      'hub.verify_token'?: string;
      'hub.challenge'?: string;
    };

    if (
      query['hub.mode'] === 'subscribe' &&
      query['hub.verify_token'] === config.whatsappVerifyToken
    ) {
      return reply.code(200).send(query['hub.challenge']);
    }

    return reply.code(403).send('Forbidden');
  });

  // Incoming messages (POST)
  app.post('/webhook/whatsapp', async (request, reply) => {
    const body = request.body as { entry?: unknown[] };

    // Always respond 200 quickly so Meta doesn't retry
    reply.code(200).send({ status: 'received' });

    const incoming = extractIncomingMessages(body as Parameters<typeof extractIncomingMessages>[0]);

    for (const msg of incoming) {
      try {
        const tenant = await getTenantByPhoneNumberId(msg.phoneNumberId);

        if (!tenant) {
          console.warn(`No tenant for phone_number_id: ${msg.phoneNumberId}`);
          continue;
        }

        if (tenant.status !== 'active') {
          await sendWhatsAppMessage(
            msg.phoneNumberId,
            msg.from,
            `Thanks for reaching out to ${tenant.business_name}. This assistant is not active yet — please check back soon.`,
          );
          continue;
        }

        const replyText = await generateReply(tenant, msg.from, msg.text);
        await sendWhatsAppMessage(msg.phoneNumberId, msg.from, replyText);
      } catch (err) {
        console.error('Error handling WhatsApp message:', err);
      }
    }
  });
}
