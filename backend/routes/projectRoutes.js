import express from 'express';
import {
  createProject,
  getProjects,
  updateProject,
} from '../controllers/projectController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const projectRouter = express.Router();

projectRouter.use(protect);

projectRouter.get('/', getProjects);
projectRouter.post('/', authorizeRoles('Admin', 'Manager'), createProject);
projectRouter.put('/:id', authorizeRoles('Admin', 'Manager'), updateProject);
projectRouter.patch('/:id', authorizeRoles('Admin', 'Manager'), updateProject);

export default projectRouter;
