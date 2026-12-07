import { env } from 'node:process';
import rateLimit from 'express-rate-limit';

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(env.AUTH_RATE_LIMIT_MAX) || 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      message: 'Too many authentication attempts. Please try again later.',
    });
  },
});

export const adminRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(env.ADMIN_RATE_LIMIT_MAX) || 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      message: 'Too many management requests. Please slow down and try again.',
    });
  },
});
