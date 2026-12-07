import express from 'express';
import {
  createUser,
  deleteUser,
  getAllUsers,
  getEmployees,
  getUserById,
  updateUser,
  updateUserStatus,
} from '../controllers/userController.js';
import { protect } from '../middleware/authMiddleware.js';
import { adminRateLimiter } from '../middleware/rateLimitMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const userRouter = express.Router();

userRouter.use(protect);
userRouter.use(adminRateLimiter);

userRouter.get('/employees', authorizeRoles('Admin', 'Manager'), getEmployees);
userRouter.get('/', authorizeRoles('Admin'), getAllUsers);
userRouter.get('/:id', authorizeRoles('Admin', 'Manager'), getUserById);
userRouter.post('/', authorizeRoles('Admin'), createUser);
userRouter.put('/:id', authorizeRoles('Admin'), updateUser);
userRouter.patch('/:id/status', authorizeRoles('Admin'), updateUserStatus);
userRouter.delete('/:id', authorizeRoles('Admin'), deleteUser);

export default userRouter;
