import Fastify from 'fastify';
import formbody from '@fastify/formbody';
import multipart from '@fastify/multipart';
import view from '@fastify/view';
import ejs from 'ejs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config.js';
import { healthRoutes } from './routes/health.js';
import { webhookRoutes } from './routes/webhook.js';
import { uploadRoutes } from './routes/upload.js';
import { adminRoutes } from './routes/admin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function buildApp() {
  const app = Fastify({ logger: true });

  await app.register(formbody);
  await app.register(multipart, { limits: { fileSize: 20 * 1024 * 1024 } });

  await app.register(view, {
    engine: { ejs },
    root: path.join(__dirname, '../views'),
  });

  await app.register(healthRoutes);
  await app.register(webhookRoutes);
  await app.register(uploadRoutes);
  await app.register(adminRoutes);

  return app;
}

async function main() {
  const app = await buildApp();

  try {
    await app.listen({ port: config.port, host: '0.0.0.0' });
    console.log(`Server listening on http://0.0.0.0:${config.port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();

export { buildApp };
