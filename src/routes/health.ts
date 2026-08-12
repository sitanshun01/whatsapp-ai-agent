import type { FastifyInstance } from 'fastify';
import { checkDatabaseConnection } from '../db/pool.js';

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/health', async (_request, reply) => {
    const dbOk = await checkDatabaseConnection();
    const status = dbOk ? 'ok' : 'degraded';
    const code = dbOk ? 200 : 503;

    return reply.code(code).send({
      status,
      timestamp: new Date().toISOString(),
      database: dbOk ? 'connected' : 'disconnected',
    });
  });
}
