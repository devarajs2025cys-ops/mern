import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import corsConfig from './corsConfig.js';
import { AUTH_COOKIE_NAME, getJwtSecret } from './cookieConfig.js';
import logger from './logger.js';
import Project from '../models/Project.js';
import Team from '../models/Team.js';
import User, { normalizeUserRole } from '../models/User.js';

function parseCookieHeader(header = '') {
  const cookies = {};
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawValue = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

async function joinUserWorkspaceRooms(socket, user) {
  const userId = String(user._id);
  const role = normalizeUserRole(user.role);

  await socket.join(`user:${userId}`);
  await socket.join(`role:${role}`);

  const [teams, projects] = await Promise.all([
    Team.find({ $or: [{ members: user._id }, { lead: user._id }] })
      .select('_id')
      .lean(),
    Project.find({
      $or: [{ members: user._id }, { managerId: user._id }, { createdBy: user._id }],
    })
      .select('_id')
      .lean(),
  ]);

  const dynamicRooms = [
    ...teams.map((t) => `team:${String(t._id)}`),
    ...projects.map((p) => `project:${String(p._id)}`),
  ];

  if (dynamicRooms.length > 0) {
    await socket.join(dynamicRooms);
  }
}

export function initSocketIO(httpServer, app) {
  const io = new Server(httpServer, {
    cors: {
      origin: corsConfig.origin,
      credentials: true,
      methods: ['GET', 'POST'],
    },
  });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookieHeader(socket.handshake.headers?.cookie || '');
      const token = cookies[AUTH_COOKIE_NAME] || socket.handshake.auth?.token || '';
      if (!token) {
        return next(new Error('Unauthorized: missing authentication token.'));
      }

      const decoded = jwt.verify(String(token).trim(), getJwtSecret());
      const user = await User.findById(decoded.id);
      if (!user) {
        return next(new Error('Unauthorized: account not found.'));
      }
      if (user.isActive === false) {
        return next(new Error('Forbidden: account is deactivated.'));
      }

      user.role = normalizeUserRole(user.role);
      socket.user = user;
      return next();
    } catch {
      return next(new Error('Unauthorized: invalid or expired token.'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = String(socket.user._id);
    logger.info('Socket connected', { userId, socketId: socket.id });
    socket.onAny((eventName) => {
      logger.info('Socket event received', { eventName, userId, socketId: socket.id });
    });
    socket.onAnyOutgoing((eventName) => {
      logger.info('Socket event sent', { eventName, userId, socketId: socket.id });
    });
    socket.on('disconnect', (reason) => {
      logger.info('Socket disconnected', { reason, userId, socketId: socket.id });
    });

    try {
      await joinUserWorkspaceRooms(socket, socket.user);
      socket.emit('socket:ready', {
        userId,
        role: socket.user.role,
      });
    } catch (error) {
      logger.error('Failed to join socket workspace rooms', {
        error: error.message,
        userId,
        socketId: socket.id,
      });
      socket.disconnect(true);
    }
  });

  if (app?.set) {
    app.set('io', io);
  }

  return io;
}

export function syncUsersRoom(io, userIds = [], room, action = 'join') {
  if (!io || !room) return;
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean).map(String)));
  for (const userId of uniqueIds) {
    const selector = io.in(`user:${userId}`);
    if (action === 'leave') {
      selector.socketsLeave(room);
    } else {
      selector.socketsJoin(room);
    }
  }
}

export function disconnectUserSockets(io, userId, reason = 'Account deactivated.') {
  if (!io || !userId) return;
  const room = `user:${String(userId)}`;
  io.to(room).emit('account:deactivated', { message: reason });
  io.in(room).disconnectSockets(true);
}
