import express from 'express';
import {
  deleteProfileImage,
  getMe,
  getUsers,
  login,
  register,
  updateProfile,
  uploadProfileImage,
} from '../controllers/authController.js';
import { uploadProfileImageField } from '../config/profileImageUploadConfig.js';
import { protect } from '../middleware/authMiddleware.js';

const authRouter = express.Router();

authRouter.post('/register', register);
authRouter.post('/login', login);
authRouter.get('/me', protect, getMe);
authRouter.put('/profile', protect, updateProfile);
authRouter.post(
  '/profile/image',
  protect,
  uploadProfileImageField,
  uploadProfileImage
);
authRouter.delete('/profile/image', protect, deleteProfileImage);
authRouter.get('/users', getUsers);

export default authRouter;
