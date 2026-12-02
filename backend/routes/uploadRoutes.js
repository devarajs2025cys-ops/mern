import express from 'express';
import { uploadFile } from '../controllers/uploadController.js';
import { upload } from '../config/uploadConfig.js';

const uploadRouter = express.Router();

uploadRouter.post('/', upload.single('file'), uploadFile);

export default uploadRouter;
