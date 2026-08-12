import type { FastifyInstance } from 'fastify';
import { BUSINESS_TYPES } from '../prompts/templates.js';
import {
  createTenant,
  getTenantById,
  listTenants,
  listDocuments,
  listConversations,
  getConversationMessages,
  updateTenantStatus,
} from '../services/tenant.js';
import { ingestFileBuffer } from '../services/ingestion.js';

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  app.get('/admin', async (_request, reply) => {
    const tenants = await listTenants();
    return reply.view('admin/index.ejs', { tenants, businessTypes: BUSINESS_TYPES });
  });

  app.get('/admin/tenants/new', async (_request, reply) => {
    return reply.view('admin/new-tenant.ejs', { businessTypes: BUSINESS_TYPES });
  });

  app.post('/admin/tenants', async (request, reply) => {
    const body = request.body as {
      business_name?: string;
      business_type?: string;
      whatsapp_phone_number_id?: string;
      system_prompt_override?: string;
    };

    if (!body.business_name || !body.business_type || !body.whatsapp_phone_number_id) {
      return reply.code(400).send({ error: 'Missing required fields' });
    }

    const tenant = await createTenant({
      business_name: body.business_name,
      business_type: body.business_type,
      whatsapp_phone_number_id: body.whatsapp_phone_number_id,
      system_prompt_override: body.system_prompt_override || undefined,
      status: 'onboarding',
    });

    return reply.redirect(`/admin/tenants/${tenant.id}`);
  });

  app.get('/admin/tenants/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const query = request.query as { error?: string; uploaded?: string; deployed?: string };

    const tenant = await getTenantById(id);
    if (!tenant) {
      return reply.code(404).send('Tenant not found');
    }

    const documents = await listDocuments(id);
    const conversations = await listConversations(id);

    let flashMessage: string | undefined;
    let flashType: 'error' | 'success' | undefined;
    if (query.error) {
      flashMessage = decodeURIComponent(query.error);
      flashType = 'error';
    } else if (query.uploaded) {
      flashMessage = 'Document uploaded and ingested successfully.';
      flashType = 'success';
    } else if (query.deployed) {
      flashMessage = 'Tenant deployed and activated.';
      flashType = 'success';
    }

    return reply.view('admin/tenant.ejs', {
      tenant,
      documents,
      conversations,
      businessTypes: BUSINESS_TYPES,
      flashMessage,
      flashType,
    });
  });

  app.post('/admin/tenants/:id/upload', async (request, reply) => {
    const { id } = request.params as { id: string };
    const tenant = await getTenantById(id);
    if (!tenant) {
      return reply.code(404).send({ error: 'Tenant not found' });
    }

    const data = await request.file();
    if (!data) {
      return reply.redirect(`/admin/tenants/${id}?error=no_file`);
    }

    const buffer = await data.toBuffer();
    try {
      await ingestFileBuffer(id, data.filename, buffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upload failed';
      return reply.redirect(`/admin/tenants/${id}?error=${encodeURIComponent(message)}`);
    }

    return reply.redirect(`/admin/tenants/${id}?uploaded=1`);
  });

  app.post('/admin/tenants/:id/deploy', async (request, reply) => {
    const { id } = request.params as { id: string };
    const tenant = await getTenantById(id);
    if (!tenant) {
      return reply.code(404).send({ error: 'Tenant not found' });
    }

    const documents = await listDocuments(id);
    if (documents.length === 0) {
      return reply.redirect(`/admin/tenants/${id}?error=no_documents`);
    }

    await updateTenantStatus(id, 'active');
    return reply.redirect(`/admin/tenants/${id}?deployed=1`);
  });

  app.get('/admin/tenants/:tenantId/conversations/:conversationId', async (request, reply) => {
    const { tenantId, conversationId } = request.params as {
      tenantId: string;
      conversationId: string;
    };

    const tenant = await getTenantById(tenantId);
    if (!tenant) {
      return reply.code(404).send('Tenant not found');
    }

    const messages = await getConversationMessages(conversationId, tenantId);

    return reply.view('admin/conversation.ejs', { tenant, conversationId, messages });
  });
}
