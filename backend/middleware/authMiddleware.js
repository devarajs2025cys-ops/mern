import jwt from 'jsonwebtoken';
import { AUTH_COOKIE_NAME, getJwtSecret } from '../config/cookieConfig.js';
import User, { normalizeUserRole } from '../models/User.js';

function extractTokenFromRequest(req) {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }

  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken) return bearerToken;
  }

  return '';
}

export async function protect(req, res, next) {
  const token = extractTokenFromRequest(req);
  if (!token) {
    res.status(401);
    return next(new Error('Not authorized: missing authentication token.'));
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (decoded.purpose && decoded.purpose !== 'auth') {
      res.status(401);
      return next(new Error('Not authorized: invalid token scope.'));
    }
    const user = await User.findById(decoded.id);
    if (!user) {
      res.status(401);
      return next(new Error('Not authorized: account not found.'));
    }
    if (user.isActive === false) {
      res.status(403);
      return next(new Error('Account is deactivated. Contact an administrator.'));
    }
    user.role = normalizeUserRole(user.role);
    req.user = user;
    req.auth = decoded;
    return next();
  } catch {
    res.status(401);
    return next(new Error('Not authorized: invalid or expired token.'));
  }
}
