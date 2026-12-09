import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import process, { env } from 'node:process';
import logger from './logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..');
const DEFAULT_LOCAL_URI = 'mongodb://127.0.0.1:27017/pulseworks_ai';
let memoryServer = null;

/**
 * Connects Mongoose to MONGODB_URI.
 * Falls back to mongodb-memory-server in non-production when ENABLE_IN_MEMORY_FALLBACK=true
 * and no local/remote MongoDB instance is reachable.
 */
export async function connectDB() {
  const configuredUri = env.MONGODB_URI?.trim();
  const uri = configuredUri || (env.NODE_ENV === 'production' ? '' : DEFAULT_LOCAL_URI);

  if (!uri) {
    throw new Error('MONGODB_URI environment variable is required in production.');
  }

  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: env.NODE_ENV === 'production' ? 15000 : 3000,
    });
    return {
      host: conn.connection.host,
      name: conn.connection.name,
      isInMemory: false,
    };
  } catch (err) {
    const allowFallback =
      env.ENABLE_IN_MEMORY_FALLBACK === 'true' && env.NODE_ENV !== 'production';

    if (!allowFallback) {
      throw err;
    }

    const prevCwd = process.cwd();
    let MongoMemoryServer;
    try {
      process.chdir(backendRoot);
      ({ MongoMemoryServer } = await import('mongodb-memory-server'));
    } finally {
      process.chdir(prevCwd);
    }

    memoryServer = await MongoMemoryServer.create();
    const conn = await mongoose.connect(memoryServer.getUri());
    return {
      host: conn.connection.host,
      name: conn.connection.name,
      isInMemory: true,
    };
  }
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

process.on('unhandledRejection', (err) => {
  logger.error('Unhandled database error:', err);
});
