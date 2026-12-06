import mongoose from 'mongoose';
import User, { USER_ROLES, normalizeUserRole } from '../models/User.js';

function sanitizeUser(user) {
  return {
    id: user._id,
    fullName: user.fullName,
    email: user.email,
    role: normalizeUserRole(user.role),
    profileImage: user.profileImage || { secure_url: '', public_id: '' },
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function getAllUsers(_req, res, next) {
  try {
    const users = await User.find({}).sort({ createdAt: 1 });
    return res.status(200).json(users.map(sanitizeUser));
  } catch (err) {
    return next(err);
  }
}

export async function getEmployees(_req, res, next) {
  try {
    const employees = await User.find({
      role: { $in: ['Employee', 'employee', 'member'] },
    })
      .select('fullName email role profileImage createdAt updatedAt')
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
    const { fullName, email, password, role = 'Employee' } = req.body ?? {};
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
    });

    return res.status(201).json(sanitizeUser(user));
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

    const { fullName, email, role } = req.body ?? {};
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

    const updated = await user.save();
    return res.status(200).json(sanitizeUser(updated));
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
    return res.status(200).json({ message: 'User deleted.', id: req.params.id });
  } catch (err) {
    return next(err);
  }
}
