import express from 'express';
import { uploadFile } from '../controllers/uploadController.js';
import { upload } from '../config/uploadConfig.js';
import { protect } from '../middleware/authMiddleware.js';

const uploadRouter = express.Router();

uploadRouter.post('/', protect, upload.single('file'), uploadFile);

export default uploadRouter;
