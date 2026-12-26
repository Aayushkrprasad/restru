import { connectDatabase, disconnectDatabase } from './config/db';
import { seedDatabase } from './seedData';

async function run() {
  const force = process.argv.includes('--force');
  await connectDatabase();
  await seedDatabase({ force });
  await disconnectDatabase();
}

run().catch((err) => {
  console.error('[Seed] Failed:', err);
  process.exit(1);
});
