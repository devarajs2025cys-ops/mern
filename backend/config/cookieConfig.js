import jwt from 'jsonwebtoken';
import { env } from 'node:process';

export const AUTH_COOKIE_NAME = env.AUTH_COOKIE_NAME || 'token';
export const AUTH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function getJwtSecret() {
  return env.JWT_SECRET || 'pulseworks-dev-secret-change-in-production';
}

export function signAuthToken(user) {
  return jwt.sign(
    { id: String(user._id), role: user.role },
    getJwtSecret(),
    { expiresIn: env.JWT_EXPIRES_IN || '7d' }
  );
}

export function signSocketToken(user) {
  return jwt.sign(
    { id: String(user._id), role: user.role, purpose: 'socket' },
    getJwtSecret(),
    { expiresIn: '5m' }
  );
}

/**
 * Shared cookie options for res.cookie() and res.clearCookie() so attributes always match.
 */
export function getAuthCookieOptions({ clear = false } = {}) {
  const isProduction = env.NODE_ENV === 'production';
  const sameSite = (
    env.COOKIE_SAME_SITE || (isProduction ? 'strict' : 'lax')
  )
    .trim()
    .toLowerCase();
  const secure =
    isProduction || env.COOKIE_SECURE === 'true' || sameSite === 'none';

  const options = {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
  };

  if (!clear) {
    options.maxAge = AUTH_COOKIE_MAX_AGE_MS;
  }

  return options;
}
