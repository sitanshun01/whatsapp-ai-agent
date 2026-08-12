import type { FastifyInstance } from 'fastify';
import { ingestFileBuffer } from '../services/ingestion.js';
import { getTenantById, updateTenantStatus } from '../services/tenant.js';

export async function uploadRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/tenants/:tenantId/documents', async (request, reply) => {
    const { tenantId } = request.params as { tenantId: string };

    const tenant = await getTenantById(tenantId);
    if (!tenant) {
      return reply.code(404).send({ error: 'Tenant not found' });
    }

    const data = await request.file();
    if (!data) {
      return reply.code(400).send({ error: 'No file uploaded' });
    }

    const buffer = await data.toBuffer();
    const filename = data.filename;

    if (!filename) {
      return reply.code(400).send({ error: 'Filename is required' });
    }

    try {
      const result = await ingestFileBuffer(tenantId, filename, buffer);
      return reply.send({
        success: true,
        documentId: result.documentId,
        chunkCount: result.chunkCount,
        filename,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Ingestion failed';
      return reply.code(400).send({ error: message });
    }
  });

  app.post('/api/tenants/:tenantId/activate', async (request, reply) => {
    const { tenantId } = request.params as { tenantId: string };
    const tenant = await getTenantById(tenantId);
    if (!tenant) {
      return reply.code(404).send({ error: 'Tenant not found' });
    }
    await updateTenantStatus(tenantId, 'active');
    return reply.send({ success: true, status: 'active' });
  });
}
