import jwt from 'jsonwebtoken';
import { env } from 'node:process';
import User from '../models/User.js';

export async function protect(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401);
    return next(new Error('Not authorized: missing token.'));
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401);
    return next(new Error('Not authorized: empty token.'));
  }

  try {
    const secret = env.JWT_SECRET || 'pulseworks-dev-secret-change-in-production';
    const decoded = jwt.verify(token, secret);
    const user = await User.findById(decoded.id);
    if (!user) {
      res.status(401);
      return next(new Error('Not authorized: account not found.'));
    }
    req.user = user;
    return next();
  } catch {
    res.status(401);
    return next(new Error('Not authorized: invalid or expired token.'));
  }
}
