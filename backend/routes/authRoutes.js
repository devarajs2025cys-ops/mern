import express from 'express';
import { getUsers, login, register } from '../controllers/authController.js';

const authRouter = express.Router();

authRouter.post('/register', register);
authRouter.post('/login', login);
authRouter.get('/users', getUsers);

export default authRouter;
