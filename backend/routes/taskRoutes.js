import express from 'express';
import { upload } from '../config/uploadConfig.js';
import {
  createTask,
  deleteTask,
  deleteTaskReport,
  getTaskById,
  getTasks,
  updateTask,
  uploadTaskReport,
} from '../controllers/taskController.js';

const taskRouter = express.Router();

taskRouter.get('/', getTasks);
taskRouter.get('/:id', getTaskById);
taskRouter.post('/', createTask);
taskRouter.put('/:id', updateTask);
taskRouter.patch('/:id', updateTask);
taskRouter.post('/:id/report', upload.single('file'), uploadTaskReport);
taskRouter.delete('/:id/report', deleteTaskReport);
taskRouter.delete('/:id', deleteTask);

export default taskRouter;
