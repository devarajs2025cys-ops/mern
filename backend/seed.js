import './config/loadEnv.js';
import process from 'node:process';
import { connectDB, disconnectDB } from './config/dbConfig.js';
import logger from './config/logger.js';
import { seedDatabase } from './data/seedData.js';

try {
  const conn = await connectDB();
  const result = await seedDatabase({ reset: true });
  logger.info(
    `Seeded ${result.tasks} tasks and ${result.users} users (${conn.isInMemory ? 'in-memory' : conn.host})`
  );
} catch (err) {
  logger.error('Seed failed:', err);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
