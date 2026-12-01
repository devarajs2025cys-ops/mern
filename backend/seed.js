import './config/loadEnv.js';
import process from 'node:process';
import { connectDB, disconnectDB } from './config/dbConfig.js';
import { seedDatabase } from './data/seedData.js';

try {
  const conn = await connectDB();
  const result = await seedDatabase({ reset: true });
  console.log(
    `Seeded ${result.tasks} tasks and ${result.users} users (${conn.isInMemory ? 'in-memory' : conn.host})`
  );
} catch (err) {
  console.error('Seed failed:', err.message);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
