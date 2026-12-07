import express from 'express';
import { taskReportUpload } from '../config/uploadConfig.js';
import {
  addTaskComment,
  createTask,
  deleteTask,
  deleteTaskReport,
  getTaskById,
  getTasks,
  updateTask,
  uploadTaskReport,
} from '../controllers/taskController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const taskRouter = express.Router();

taskRouter.use(protect);

taskRouter.get('/', getTasks);
taskRouter.get('/:id', getTaskById);
taskRouter.post('/', authorizeRoles('Admin', 'Manager'), createTask);
taskRouter.put('/:id', updateTask);
taskRouter.patch('/:id', updateTask);
taskRouter.post('/:id/comments', addTaskComment);
taskRouter.post('/:id/report', taskReportUpload.single('file'), uploadTaskReport);
taskRouter.delete('/:id/report', deleteTaskReport);
taskRouter.delete('/:id', authorizeRoles('Admin'), deleteTask);

export default taskRouter;
