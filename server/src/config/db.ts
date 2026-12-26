import mongoose from 'mongoose';
import { env } from './env';

let memoryServer: { getUri(): string; stop(): Promise<boolean> } | null = null;

export async function connectDatabase(): Promise<{ inMemory: boolean; uri: string }> {
  if (env.useInMemoryDb) {
    if (env.isProd) {
      throw new Error('In-memory MongoDB cannot be used in production.');
    }
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const fs = await import('fs');
    const path = await import('path');
    const dbPath = path.resolve(process.cwd(), '.mongo-data');
    if (!fs.existsSync(dbPath)) fs.mkdirSync(dbPath, { recursive: true });
    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbPath,
        storageEngine: 'wiredTiger',
        args: ['--wiredTigerCacheSizeGB', '0.25'],
      },
    });
    const uri = memoryServer.getUri();
    await mongoose.connect(uri);
    console.log('[DB] Connected to in-memory MongoDB instance (demo mode)');
    return { inMemory: true, uri };
  }

  await mongoose.connect(env.mongodbUri);
  console.log('[DB] Connected to MongoDB');
  return { inMemory: false, uri: env.mongodbUri };
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
