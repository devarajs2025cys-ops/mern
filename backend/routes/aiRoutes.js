import express from 'express';
import { summarizeTask } from '../controllers/aiController.js';
import aiRateLimiter from '../middleware/aiRateLimiter.js';

const aiRouter = express.Router();

aiRouter.post('/', aiRateLimiter, summarizeTask);

export default aiRouter;
