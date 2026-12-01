import jwt from 'jsonwebtoken';
import { env } from 'node:process';
import User from '../models/User.js';

function signToken(userId) {
  const secret = env.JWT_SECRET || 'pulseworks-dev-secret-change-in-production';
  return jwt.sign({ id: userId }, secret, { expiresIn: '7d' });
}

function sanitizeUser(user) {
  return {
    id: user._id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export async function register(req, res, next) {
  try {
    const { fullName, email, password } = req.body ?? {};
    if (!fullName || !email || !password) {
      res.status(400);
      return next(new Error('Full name, email, and password are required.'));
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
      role: 'member',
    });

    return res.status(201).json({
      user: sanitizeUser(user),
      token: signToken(user._id),
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      res.status(400);
      return next(new Error('Email and password are required.'));
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    if (!user || !(await user.matchPassword(password))) {
      res.status(401);
      return next(new Error('Invalid email or password.'));
    }

    return res.status(200).json({
      user: sanitizeUser(user),
      token: signToken(user._id),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMe(req, res) {
  return res.status(200).json({ user: sanitizeUser(req.user) });
}

export async function updateProfile(req, res, next) {
  try {
    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      res.status(404);
      return next(new Error('User not found.'));
    }

    if (req.body?.fullName) {
      user.fullName = String(req.body.fullName).trim();
    }

    if (req.body?.password) {
      if (String(req.body.password).length < 6) {
        res.status(400);
        return next(new Error('Password must be at least 6 characters.'));
      }
      user.password = req.body.password;
    }

    const updated = await user.save();
    return res.status(200).json({ user: sanitizeUser(updated) });
  } catch (err) {
    return next(err);
  }
}

export async function getUsers(_req, res, next) {
  try {
    const users = await User.find({})
      .select('fullName email role createdAt')
      .sort({ createdAt: 1 });
    return res.status(200).json(users.map(sanitizeUser));
  } catch (err) {
    return next(err);
  }
}
