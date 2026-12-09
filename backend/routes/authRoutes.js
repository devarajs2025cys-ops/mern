import express from 'express';
import {
  deleteProfileImage,
  getMe,
  getSocketToken,
  getUsers,
  login,
  logout,
  register,
  updateProfile,
  uploadProfileImage,
} from '../controllers/authController.js';
import { uploadProfileImageField } from '../config/profileImageUploadConfig.js';
import { protect } from '../middleware/authMiddleware.js';
import { authRateLimiter } from '../middleware/rateLimitMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const authRouter = express.Router();

authRouter.post('/register', authRateLimiter, register);
authRouter.post('/login', authRateLimiter, login);
authRouter.post('/logout', logout);
authRouter.get('/me', protect, getMe);
authRouter.get('/socket-token', protect, getSocketToken);
authRouter.put('/profile', protect, updateProfile);
authRouter.post(
  '/profile/image',
  protect,
  uploadProfileImageField,
  uploadProfileImage
);
authRouter.delete('/profile/image', protect, deleteProfileImage);
authRouter.get('/users', protect, authorizeRoles('Admin'), getUsers);

export default authRouter;
