import { normalizeUserRole } from '../models/User.js';

/**
 * Reusable RBAC middleware enforcing one or more allowed user roles.
 */
export function authorizeRoles(...allowedRoles) {
  const normalizedAllowed = new Set(allowedRoles.map(normalizeUserRole));

  return (req, res, next) => {
    if (!req.user) {
      res.status(401);
      return next(new Error('Not authorized: authentication required.'));
    }

    const userRole = normalizeUserRole(req.user.role);
    if (!normalizedAllowed.has(userRole)) {
      res.status(403);
      return next(
        new Error(
          `Forbidden: requires one of the following roles (${allowedRoles.join(', ')}).`
        )
      );
    }

    return next();
  };
}

export const authorize = authorizeRoles;
