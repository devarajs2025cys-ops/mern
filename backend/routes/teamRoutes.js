import express from 'express';
import {
  addTeamMember,
  createTeam,
  getTeams,
  removeTeamMember,
  updateTeam,
} from '../controllers/teamController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const teamRouter = express.Router();

teamRouter.use(protect);

teamRouter.get('/', getTeams);
teamRouter.post('/', authorizeRoles('Admin', 'Manager'), createTeam);
teamRouter.put('/:id', authorizeRoles('Admin', 'Manager'), updateTeam);
teamRouter.post('/:id/members', authorizeRoles('Admin', 'Manager'), addTeamMember);
teamRouter.delete(
  '/:id/members/:userId',
  authorizeRoles('Admin', 'Manager'),
  removeTeamMember
);

export default teamRouter;
