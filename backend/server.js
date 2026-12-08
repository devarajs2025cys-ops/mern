import './config/loadEnv.js';
import http from 'node:http';
import process, { env } from 'node:process';
import app from './app.js';
import { connectDB, disconnectDB } from './config/dbConfig.js';
import logger from './config/logger.js';
import { initSocketIO } from './config/socketConfig.js';
import { seedDatabase } from './data/seedData.js';

const port = Number(env.PORT) || 5000;

try {
  const { host, name, isInMemory } = await connectDB();
  logger.info(
    isInMemory
      ? 'MongoDB connected (in-memory fallback active — start mongod or configure MONGODB_URI for persistent DB)'
      : `MongoDB connected: ${host}/${name}`
  );

  const seeded = await seedDatabase({ reset: false });
  if (seeded.seeded) {
    logger.info(`Seeded ${seeded.tasks} tasks and ${seeded.users} team members`);
  }

  const httpServer = http.createServer(app);
  const io = initSocketIO(httpServer, app);

  httpServer.listen(port, () => {
    logger.info(`PulseWorks-AI API listening on http://localhost:${port}`);
  });

  const shutdown = async () => {
    io.close();
    httpServer.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
} catch (error) {
  logger.error('Failed to start server:', error);
  process.exit(1);
}
