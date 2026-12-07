import express from 'express';
import {
  getRecentActivities,
  getUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../controllers/activityController.js';
import { protect } from '../middleware/authMiddleware.js';

const activityRouter = express.Router();

activityRouter.use(protect);

activityRouter.get('/', getRecentActivities);
activityRouter.get('/notifications', getUserNotifications);
activityRouter.patch('/notifications/read-all', markAllNotificationsRead);
activityRouter.patch('/notifications/:id/read', markNotificationRead);

export default activityRouter;
