import mongoose from 'mongoose';
import { disconnectUserSockets } from '../config/socketConfig.js';
import User, { USER_ROLES, normalizeUserRole } from '../models/User.js';
import {
  emitRealtimeEvent,
  recordAndBroadcastActivity,
} from '../services/activityService.js';

function sanitizeUser(user) {
  return {
    id: String(user._id),
    fullName: user.fullName,
    email: user.email,
    role: normalizeUserRole(user.role),
    isActive: user.isActive !== false,
    profileImage: user.profileImage || { secure_url: '', public_id: '' },
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

async function getOtherAdminIds(excludeUserId) {
  const admins = await User.find({
    role: { $in: ['Admin', 'admin'] },
    isActive: { $ne: false },
    ...(excludeUserId ? { _id: { $ne: excludeUserId } } : {}),
  })
    .select('_id')
    .lean();
  return admins.map((a) => String(a._id));
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function getAllUsers(req, res, next) {
  try {
    const query = {};
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      query.$or = [{ fullName: regex }, { email: regex }];
    }

    const rawRole = typeof req.query.role === 'string' ? req.query.role.trim() : '';
    if (rawRole && rawRole.toLowerCase() !== 'all') {
      const normalizedRole = normalizeUserRole(rawRole);
      if (USER_ROLES.includes(normalizedRole)) {
        query.role = {
          $in: [normalizedRole, normalizedRole.toLowerCase()],
        };
      }
    }

    const rawIsActive = req.query.isActive;
    if (rawIsActive === 'true' || rawIsActive === true) {
      query.isActive = { $ne: false };
    } else if (rawIsActive === 'false' || rawIsActive === false) {
      query.isActive = false;
    }

    const isPaginated =
      req.query.page !== undefined ||
      req.query.limit !== undefined ||
      req.query.paginated === 'true';

    if (!isPaginated) {
      const users = await User.find(query).sort({ createdAt: 1 });
      return res.status(200).json(users.map(sanitizeUser));
    }

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const [total, users] = await Promise.all([
      User.countDocuments(query),
      User.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
    ]);

    return res.status(200).json({
      users: users.map(sanitizeUser),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getEmployees(_req, res, next) {
  try {
    const employees = await User.find({
      role: { $in: ['Employee', 'employee', 'member'] },
    })
      .select('fullName email role isActive profileImage createdAt updatedAt')
      .sort({ createdAt: 1 });
    return res.status(200).json(employees.map(sanitizeUser));
  } catch (err) {
    return next(err);
  }
}

export async function getUserById(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid user identifier.'));
  }

  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      res.status(404);
      return next(new Error('User not found.'));
    }

    const requesterRole = normalizeUserRole(req.user?.role);
    const targetRole = normalizeUserRole(user.role);
    const isSelf = String(user._id) === String(req.user?._id);

    if (requesterRole === 'Manager' && targetRole !== 'Employee' && !isSelf) {
      res.status(403);
      return next(
        new Error('Forbidden: managers can only view employee details or their own profile.')
      );
    }

    return res.status(200).json(sanitizeUser(user));
  } catch (err) {
    return next(err);
  }
}

export async function createUser(req, res, next) {
  try {
    const {
      fullName,
      email,
      password,
      role = 'Employee',
      isActive = true,
    } = req.body ?? {};
    if (!fullName || !email || !password) {
      res.status(400);
      return next(new Error('Full name, email, and password are required.'));
    }

    const normalizedRole = normalizeUserRole(role);
    if (!USER_ROLES.includes(normalizedRole)) {
      res.status(400);
      return next(new Error('Role must be Admin, Manager, or Employee.'));
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      res.status(409);
      return next(new Error('An account with this email already exists.'));
    }

    const user = await User.create({
      fullName: String(fullName).trim(),
      email: normalizedEmail,
      password,
      role: normalizedRole,
      isActive: Boolean(isActive),
    });

    const sanitized = sanitizeUser(user);
    const otherAdminIds = await getOtherAdminIds(req.user?._id);

    if (req.user?._id) {
      await recordAndBroadcastActivity({
        app: req.app,
        type: 'admin.user_created',
        category: 'Admin',
        message: `${req.user.fullName} created ${user.role} user ${user.fullName}.`,
        performedBy: req.user._id,
        performedByName: req.user.fullName,
        targetUser: user._id,
        targetUsers: otherAdminIds,
        rooms: otherAdminIds.length > 0 ? ['role:Admin'] : [],
      });
    }

    emitRealtimeEvent(req.app, ['role:Admin'], 'user:created', sanitized);

    return res.status(201).json(sanitized);
  } catch (err) {
    return next(err);
  }
}

export async function updateUser(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid user identifier.'));
  }

  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      res.status(404);
      return next(new Error('User not found.'));
    }

    const previousIsActive = user.isActive !== false;
    const { fullName, email, role, isActive } = req.body ?? {};
    if (fullName !== undefined) user.fullName = String(fullName).trim();
    if (email !== undefined) user.email = String(email).trim().toLowerCase();
    if (role !== undefined) {
      const normalizedRole = normalizeUserRole(role);
      if (!USER_ROLES.includes(normalizedRole)) {
        res.status(400);
        return next(new Error('Role must be Admin, Manager, or Employee.'));
      }
      user.role = normalizedRole;
    }
    if (isActive !== undefined) {
      if (String(user._id) === String(req.user?._id) && !isActive) {
        res.status(400);
        return next(new Error('Admins cannot deactivate their own account.'));
      }
      user.isActive = Boolean(isActive);
    }

    const updated = await user.save();
    const sanitized = sanitizeUser(updated);
    const nextIsActive = updated.isActive !== false;

    if (!nextIsActive) {
      disconnectUserSockets(
        req.app.get('io'),
        updated._id,
        'Your account was deactivated by an Admin.'
      );
    }

    if (req.user?._id) {
      const otherAdminIds = await getOtherAdminIds(req.user._id);
      const statusChanged = isActive !== undefined && nextIsActive !== previousIsActive;
      const type = statusChanged
        ? nextIsActive
          ? 'admin.user_activated'
          : 'admin.user_deactivated'
        : 'admin.user_updated';
      const actionText = statusChanged
        ? nextIsActive
          ? 'activated'
          : 'deactivated'
        : 'updated';

      await recordAndBroadcastActivity({
        app: req.app,
        type,
        category: 'Admin',
        message: `${req.user.fullName} ${actionText} user ${updated.fullName} (${updated.role}).`,
        performedBy: req.user._id,
        performedByName: req.user.fullName,
        targetUser: updated._id,
        targetUsers: otherAdminIds,
        rooms: otherAdminIds.length > 0 ? ['role:Admin'] : [],
      });
    }

    emitRealtimeEvent(req.app, ['role:Admin'], 'user:updated', sanitized);

    return res.status(200).json(sanitized);
  } catch (err) {
    return next(err);
  }
}

export async function updateUserStatus(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid user identifier.'));
  }

  const { isActive } = req.body ?? {};
  if (typeof isActive !== 'boolean') {
    res.status(400);
    return next(new Error('Boolean isActive status is required.'));
  }

  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      res.status(404);
      return next(new Error('User not found.'));
    }

    if (String(user._id) === String(req.user?._id) && !isActive) {
      res.status(400);
      return next(new Error('Admins cannot deactivate their own account.'));
    }

    user.isActive = isActive;
    const updated = await user.save();
    const sanitized = sanitizeUser(updated);

    if (!isActive) {
      disconnectUserSockets(
        req.app.get('io'),
        updated._id,
        'Your account was deactivated by an Admin.'
      );
    }

    const otherAdminIds = await getOtherAdminIds(req.user?._id);
    await recordAndBroadcastActivity({
      app: req.app,
      type: isActive ? 'admin.user_activated' : 'admin.user_deactivated',
      category: 'Admin',
      message: `${req.user.fullName} ${isActive ? 'activated' : 'deactivated'} user ${updated.fullName}.`,
      performedBy: req.user._id,
      performedByName: req.user.fullName,
      targetUser: updated._id,
      targetUsers: otherAdminIds,
      rooms: otherAdminIds.length > 0 ? ['role:Admin'] : [],
    });

    emitRealtimeEvent(req.app, ['role:Admin'], 'user:updated', sanitized);

    return res.status(200).json(sanitized);
  } catch (err) {
    return next(err);
  }
}

export async function deleteUser(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid user identifier.'));
  }

  try {
    const deleted = await User.findByIdAndDelete(req.params.id);
    if (!deleted) {
      res.status(404);
      return next(new Error('User not found.'));
    }
    disconnectUserSockets(req.app.get('io'), deleted._id, 'Your account was removed.');
    emitRealtimeEvent(req.app, ['role:Admin'], 'user:deleted', { id: req.params.id });
    return res.status(200).json({ message: 'User deleted.', id: req.params.id });
  } catch (err) {
    return next(err);
  }
}
