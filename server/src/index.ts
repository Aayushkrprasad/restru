import { connectDatabase } from './config/db';
import { env } from './config/env';
import { createApp } from './app';
import { seedDatabase } from './seedData';

async function start() {
  await connectDatabase();

  // Idempotent seed: ensures base restaurant record and admin/admin123 + kitchen/kitchen123 exist
  // NEVER adds hardcoded menu items, tables, or demo orders.
  await seedDatabase();

  const { httpServer } = createApp();
  httpServer.listen(env.port, () => {
    console.log(
      `[TableFlow API] Listening on http://localhost:${env.port} (${env.nodeEnv})`,
    );
  });
}

start().catch((err) => {
  console.error('[TableFlow API] Fatal startup error:', err);
  process.exit(1);
});
