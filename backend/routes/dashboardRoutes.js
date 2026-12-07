import express from 'express';
import { getDashboardSummary } from '../controllers/dashboardController.js';
import { protect } from '../middleware/authMiddleware.js';

const dashboardRouter = express.Router();

dashboardRouter.use(protect);
dashboardRouter.get('/summary', getDashboardSummary);

export default dashboardRouter;
