import mongoose from 'mongoose';
import Activity, { ACTIVITY_CATEGORIES } from '../models/Activity.js';
import Project from '../models/Project.js';
import Team from '../models/Team.js';
import { normalizeUserRole } from '../models/User.js';
import { formatActivity } from '../services/activityService.js';

export async function getRecentActivities(req, res, next) {
  try {
    const role = normalizeUserRole(req.user?.role);
    const parsedLimit = Number(req.query.limit);
    const limit =
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 100)
        : 30;

    const filter = {};
    if (req.query.category && ACTIVITY_CATEGORIES.includes(req.query.category)) {
      filter.category = req.query.category;
    }

    if (role !== 'Admin') {
      const [teams, projects] = await Promise.all([
        Team.find({ $or: [{ members: req.user._id }, { lead: req.user._id }] })
          .select('_id')
          .lean(),
        Project.find({
          $or: [
            { members: req.user._id },
            { managerId: req.user._id },
            { createdBy: req.user._id },
          ],
        })
          .select('_id')
          .lean(),
      ]);

      const teamIds = teams.map((t) => t._id);
      const projectIds = projects.map((p) => p._id);

      filter.$or = [
        { performedBy: req.user._id },
        { targetUser: req.user._id },
        { targetUsers: req.user._id },
        ...(teamIds.length > 0 ? [{ targetTeam: { $in: teamIds } }] : []),
        ...(projectIds.length > 0 ? [{ targetProject: { $in: projectIds } }] : []),
      ];
    }

    const docs = await Activity.find(filter)
      .sort({ timestamp: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    return res.status(200).json({
      activities: docs.map((doc) => formatActivity(doc, req.user._id)),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getUserNotifications(req, res, next) {
  try {
    const parsedLimit = Number(req.query.limit);
    const limit =
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 100)
        : 30;

    const recipientFilter = {
      $or: [{ targetUsers: req.user._id }, { targetUser: req.user._id }],
      performedBy: { $ne: req.user._id },
    };

    const [docs, unreadCount] = await Promise.all([
      Activity.find(recipientFilter)
        .sort({ timestamp: -1, createdAt: -1 })
        .limit(limit)
        .lean(),
      Activity.countDocuments({
        ...recipientFilter,
        readBy: { $ne: req.user._id },
      }),
    ]);

    return res.status(200).json({
      notifications: docs.map((doc) => formatActivity(doc, req.user._id)),
      unreadCount,
    });
  } catch (err) {
    return next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid notification identifier.'));
  }

  try {
    const updated = await Activity.findOneAndUpdate(
      {
        _id: req.params.id,
        $or: [{ targetUsers: req.user._id }, { targetUser: req.user._id }],
      },
      { $addToSet: { readBy: req.user._id } },
      { returnDocument: 'after' }
    ).lean();

    if (!updated) {
      res.status(404);
      return next(new Error('Notification not found.'));
    }

    return res.status(200).json({
      notification: formatActivity(updated, req.user._id),
    });
  } catch (err) {
    return next(err);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    await Activity.updateMany(
      {
        $or: [{ targetUsers: req.user._id }, { targetUser: req.user._id }],
        readBy: { $ne: req.user._id },
      },
      { $addToSet: { readBy: req.user._id } }
    );

    return res.status(200).json({
      message: 'All notifications marked as read.',
      unreadCount: 0,
    });
  } catch (err) {
    return next(err);
  }
}
