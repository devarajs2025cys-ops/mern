import { unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { extname, join } from 'node:path';
import mongoose from 'mongoose';
import cloudinaryDefault, { isCloudinaryConfigured } from '../config/cloudinaryConfig.js';
import { UPLOAD_DIRECTORY } from '../config/uploadConfig.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Team from '../models/Team.js';
import User, { normalizeUserRole } from '../models/User.js';
import {
  emitRealtimeEvent,
  recordAndBroadcastActivity,
  uniqueObjectIds,
} from '../services/activityService.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sameId(a, b) {
  return Boolean(a && b && String(a) === String(b));
}

function buildAssigneeFilters(user) {
  const filters = [{ assignedTo: user._id }];
  if (user.fullName) {
    filters.push({
      assignedTo: null,
      assignedEmployee: new RegExp(`^${escapeRegex(user.fullName.trim())}$`, 'i'),
    });
  }
  return filters;
}

function matchesAssignee(task, user) {
  if (task.assignedTo) {
    return sameId(task.assignedTo, user?._id);
  }
  return Boolean(
    user?.fullName &&
      task.assignedEmployee &&
      task.assignedEmployee.trim().toLowerCase() === user.fullName.trim().toLowerCase()
  );
}

function isTaskPermittedForUser(task, user) {
  const role = normalizeUserRole(user?.role);
  if (role === 'Admin') return true;

  if (role === 'Manager') {
    return (
      matchesAssignee(task, user) ||
      sameId(task.createdBy, user?._id) ||
      sameId(task.managerId, user?._id)
    );
  }
  if (role === 'Employee') {
    return matchesAssignee(task, user);
  }
  return false;
}

async function validateTaskTeamAndProjectRefs({ teamId, projectId, user }) {
  const role = normalizeUserRole(user?.role);
  let validTeamId = null;
  let validProjectId = null;

  if (teamId) {
    if (!mongoose.isValidObjectId(teamId)) {
      return { error: { status: 400, message: 'Invalid team identifier.' } };
    }
    const teamDoc = await Team.findById(teamId)
      .select('createdBy lead members')
      .lean();
    if (!teamDoc) {
      return { error: { status: 404, message: 'Referenced team not found.' } };
    }
    if (role === 'Manager') {
      const canAccessTeam =
        sameId(teamDoc.createdBy, user?._id) ||
        sameId(teamDoc.lead, user?._id) ||
        (Array.isArray(teamDoc.members) &&
          teamDoc.members.some((m) => sameId(m, user?._id)));
      if (!canAccessTeam) {
        return {
          error: {
            status: 403,
            message: 'Forbidden: you do not have access to the referenced team.',
          },
        };
      }
    }
    validTeamId = teamDoc._id;
  }

  if (projectId) {
    if (!mongoose.isValidObjectId(projectId)) {
      return { error: { status: 400, message: 'Invalid project identifier.' } };
    }
    const projectDoc = await Project.findById(projectId)
      .select('createdBy managerId team members')
      .lean();
    if (!projectDoc) {
      return { error: { status: 404, message: 'Referenced project not found.' } };
    }
    if (role === 'Manager') {
      let isTeamMember = false;
      if (projectDoc.team) {
        const pt = await Team.findById(projectDoc.team)
          .select('lead members createdBy')
          .lean();
        isTeamMember = Boolean(
          pt &&
            (sameId(pt.createdBy, user?._id) ||
              sameId(pt.lead, user?._id) ||
              (Array.isArray(pt.members) &&
                pt.members.some((m) => sameId(m, user?._id))))
        );
      }
      const canAccessProject =
        sameId(projectDoc.createdBy, user?._id) ||
        sameId(projectDoc.managerId, user?._id) ||
        (Array.isArray(projectDoc.members) &&
          projectDoc.members.some((m) => sameId(m, user?._id))) ||
        isTeamMember;
      if (!canAccessProject) {
        return {
          error: {
            status: 403,
            message: 'Forbidden: you do not have access to the referenced project.',
          },
        };
      }
    }
    validProjectId = projectDoc._id;
  }

  return { validTeamId, validProjectId };
}

async function resolveAssignedUser({ assignedTo, assignedEmployee }) {
  if (assignedTo && mongoose.isValidObjectId(assignedTo)) {
    const matched = await User.findById(assignedTo).select('fullName');
    return {
      assignedTo: matched?._id || assignedTo,
      assignedEmployee:
        assignedEmployee !== undefined && String(assignedEmployee).trim()
          ? String(assignedEmployee).trim()
          : matched?.fullName || '',
    };
  }

  if (assignedEmployee !== undefined) {
    const trimmedName = String(assignedEmployee).trim();
    if (!trimmedName) {
      return { assignedTo: null, assignedEmployee: '' };
    }
    const candidates = await User.find({
      fullName: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i'),
    })
      .select('_id fullName role')
      .lean();
    const matched =
      candidates.find((u) => normalizeUserRole(u.role) === 'Employee') ||
      candidates[0] ||
      null;
    return {
      assignedTo: matched?._id || null,
      assignedEmployee: trimmedName,
    };
  }

  return null;
}

async function getTaskNotificationContext(task, extraUserIds = []) {
  const [teamDoc, projectDoc] = await Promise.all([
    task.team ? Team.findById(task.team).select('name members lead').lean() : null,
    task.project
      ? Project.findById(task.project).select('members managerId team').lean()
      : null,
  ]);

  let projectTeamDoc = null;
  if (!teamDoc && projectDoc?.team) {
    projectTeamDoc = await Team.findById(projectDoc.team)
      .select('name members lead')
      .lean();
  }

  const resolvedTeam = teamDoc || projectTeamDoc;
  const userIds = uniqueObjectIds([
    task.assignedTo,
    task.managerId,
    task.createdBy,
    ...(resolvedTeam?.members || []),
    resolvedTeam?.lead,
    ...(projectDoc?.members || []),
    projectDoc?.managerId,
    ...extraUserIds,
  ]);

  const rooms = uniqueObjectIds([
    resolvedTeam ? `team:${String(resolvedTeam._id)}` : null,
    projectDoc ? `project:${String(projectDoc._id)}` : null,
  ]);

  return {
    targetUsers: userIds,
    targetTeam: resolvedTeam?._id || null,
    targetTeamName: resolvedTeam?.name || '',
    targetProject: projectDoc?._id || null,
    rooms,
    broadcastRooms: uniqueObjectIds([
      'role:Admin',
      ...userIds.map((id) => `user:${id}`),
      ...rooms,
    ]),
  };
}

async function safeUnlinkReport(filename) {
  if (!filename) return;
  try {
    await unlink(join(UPLOAD_DIRECTORY, filename));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

async function removeReportAsset(cloudinaryClient, reportFile) {
  if (reportFile?.publicId) {
    await cloudinaryClient.uploader.destroy(reportFile.publicId, {
      resource_type: reportFile.resourceType || 'image',
    });
  } else if (reportFile?.filename) {
    await safeUnlinkReport(reportFile.filename);
  }
}

function uploadReportToCloudinary(cloudinaryClient, file) {
  const resourceType = file.mimetype === 'application/pdf' ? 'raw' : 'image';
  const publicId = `${randomUUID()}${resourceType === 'raw' ? extname(file.originalname).toLowerCase() : ''}`;

  return new Promise((resolve, reject) => {
    const stream = cloudinaryClient.uploader.upload_stream(
      {
        folder: 'pulseworks-ai/task-reports',
        public_id: publicId,
        resource_type: resourceType,
      },
      (error, result) => {
        if (error) return reject(error);
        if (!result?.public_id || !result?.secure_url) {
          return reject(new Error('Cloudinary returned incomplete report metadata.'));
        }
        return resolve({
          publicId: result.public_id,
          resourceType: result.resource_type || resourceType,
          url: result.secure_url,
        });
      }
    );
    stream.end(file.buffer);
  });
}

function formatTask(doc) {
  return {
    id: String(doc._id),
    _id: doc._id,
    title: doc.title,
    description: doc.description,
    assignedEmployee: doc.assignedEmployee,
    priority: doc.priority,
    dueDate: doc.dueDate,
    status: doc.status,
    completed: doc.completed,
    reportFile: doc.reportFile || null,
    createdBy: doc.createdBy || null,
    managerId: doc.managerId || null,
    assignedTo: doc.assignedTo || null,
    team: doc.team || null,
    project: doc.project || null,
    comments: Array.isArray(doc.comments)
      ? doc.comments.map((comment) => ({
          id: String(comment._id),
          text: comment.text,
          author: comment.author ? String(comment.author) : null,
          authorName: comment.authorName,
          authorRole: comment.authorRole,
          createdAt: comment.createdAt,
        }))
      : [],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function getTasks(req, res, next) {
  try {
    const role = normalizeUserRole(req.user?.role);
    let baseFilter;

    if (role === 'Admin') {
      baseFilter = {};
    } else if (role === 'Manager') {
      baseFilter = {
        $or: [
          ...buildAssigneeFilters(req.user),
          { createdBy: req.user._id },
          { managerId: req.user._id },
        ],
      };
    } else if (role === 'Employee') {
      baseFilter = { $or: buildAssigneeFilters(req.user) };
    } else {
      res.status(403);
      return next(new Error('Forbidden: unrecognized account role.'));
    }

    const conditions = [];
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      conditions.push({
        $or: [
          { title: regex },
          { description: regex },
          { assignedEmployee: regex },
        ],
      });
    }

    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    if (status && status.toLowerCase() !== 'all') {
      conditions.push({ status });
    }

    const priority = typeof req.query.priority === 'string' ? req.query.priority.trim() : '';
    if (priority && priority.toLowerCase() !== 'all') {
      conditions.push({ priority });
    }

    const project = typeof req.query.project === 'string' ? req.query.project.trim() : '';
    if (project && project.toLowerCase() !== 'all') {
      if (project === 'unassigned' || project === 'none') {
        conditions.push({ project: null });
      } else if (mongoose.isValidObjectId(project)) {
        conditions.push({ project });
      }
    }

    const team = typeof req.query.team === 'string' ? req.query.team.trim() : '';
    if (team && team.toLowerCase() !== 'all' && mongoose.isValidObjectId(team)) {
      conditions.push({ team });
    }

    const assignedTo =
      typeof req.query.assignedTo === 'string' ? req.query.assignedTo.trim() : '';
    if (assignedTo && mongoose.isValidObjectId(assignedTo)) {
      conditions.push({ assignedTo });
    }

    if (req.query.overdue === 'true') {
      const today = new Date().toISOString().slice(0, 10);
      conditions.push({
        completed: false,
        status: { $ne: 'Completed' },
        dueDate: { $ne: '', $lt: today },
      });
    }

    const finalFilter =
      conditions.length > 0 ? { $and: [baseFilter, ...conditions] } : baseFilter;

    const isPaginated =
      req.query.page !== undefined ||
      req.query.limit !== undefined ||
      req.query.paginated === 'true';

    if (!isPaginated) {
      const tasks = await Task.find(finalFilter).sort({ createdAt: -1 });
      return res.status(200).json(tasks.map(formatTask));
    }

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const [total, tasks] = await Promise.all([
      Task.countDocuments(finalFilter),
      Task.find(finalFilter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    ]);

    return res.status(200).json({
      tasks: tasks.map(formatTask),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getTaskById(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid task identifier.'));
  }

  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404);
      return next(new Error('Task not found.'));
    }

    if (!isTaskPermittedForUser(task, req.user)) {
      res.status(403);
      return next(new Error('Forbidden: you do not have permission to view this task.'));
    }

    return res.status(200).json(formatTask(task));
  } catch (err) {
    return next(err);
  }
}

export async function createTask(req, res, next) {
  try {
    const {
      title,
      description,
      assignedEmployee,
      assignedTo,
      managerId,
      team,
      project,
      priority,
      dueDate,
      status = 'Not Started',
    } = req.body ?? {};

    const resolvedAssignment = await resolveAssignedUser({
      assignedTo,
      assignedEmployee,
    });

    const requesterRole = normalizeUserRole(req.user?.role);
    const resolvedManagerId =
      requesterRole === 'Manager'
        ? req.user._id
        : managerId && mongoose.isValidObjectId(managerId)
          ? managerId
          : null;

  const resolvedTeamId =
      team !== undefined && team !== null && String(team).trim() !== ''
        ? String(team).trim()
        : null;
  const resolvedProjectId =
      project !== undefined && project !== null && String(project).trim() !== ''
        ? String(project).trim()
        : null;

    const refValidation = await validateTaskTeamAndProjectRefs({
      teamId: resolvedTeamId,
      projectId: resolvedProjectId,
      user: req.user,
    });
    if (refValidation.error) {
      res.status(refValidation.error.status);
      return next(new Error(refValidation.error.message));
    }

    const task = await Task.create({
      title,
      description,
      assignedEmployee: resolvedAssignment?.assignedEmployee ?? assignedEmployee,
      assignedTo: resolvedAssignment?.assignedTo ?? null,
      managerId: resolvedManagerId,
      createdBy: req.user._id,
      team: refValidation.validTeamId,
      project: refValidation.validProjectId,
      priority,
      dueDate,
      status,
      completed: status === 'Completed',
    });

    const payload = formatTask(task);
    const context = await getTaskNotificationContext(task);

    emitRealtimeEvent(req.app, context.broadcastRooms, 'task:created', payload);

    const hasAssignee = Boolean(task.assignedTo);
    await recordAndBroadcastActivity({
      app: req.app,
      type: hasAssignee ? 'task.assigned' : 'task.created',
      category: 'Task',
      message: hasAssignee
        ? `${req.user.fullName} assigned task "${task.title}" to ${task.assignedEmployee}.`
        : `${req.user.fullName} created task "${task.title}" for ${task.assignedEmployee}.`,
      performedBy: req.user._id,
      performedByName: req.user.fullName,
      targetUser: task.assignedTo || null,
      targetUsers: context.targetUsers,
      targetTeam: context.targetTeam,
      targetTeamName: context.targetTeamName,
      targetProject: context.targetProject,
      targetTask: task._id,
      rooms: context.rooms,
    });

    return res.status(201).json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function updateTask(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid task identifier.'));
  }

  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404);
      return next(new Error('Task not found.'));
    }

    if (!isTaskPermittedForUser(task, req.user)) {
      res.status(403);
      return next(new Error('Forbidden: you do not have permission to update this task.'));
    }

    const {
      status,
      completed,
      title,
      description,
      assignedEmployee,
      assignedTo,
      managerId,
      team,
      project,
      priority,
      dueDate,
    } = req.body ?? {};

    const requesterRole = normalizeUserRole(req.user?.role);
    if (requesterRole === 'Employee') {
      const triesReassignName =
        assignedEmployee !== undefined &&
        String(assignedEmployee).trim().toLowerCase() !==
          task.assignedEmployee.trim().toLowerCase();
      const triesReassignId =
        assignedTo !== undefined &&
        String(assignedTo || '') !== String(task.assignedTo || '');
      const triesChangeManager =
        managerId !== undefined &&
        String(managerId || '') !== String(task.managerId || '');
      const triesChangeMeta =
        (title !== undefined && String(title).trim() !== task.title) ||
        (description !== undefined && String(description).trim() !== task.description) ||
        (priority !== undefined && priority !== task.priority) ||
        (dueDate !== undefined && dueDate !== task.dueDate) ||
        (team !== undefined && String(team || '') !== String(task.team || '')) ||
        (project !== undefined && String(project || '') !== String(task.project || ''));

      if (triesReassignName || triesReassignId || triesChangeManager || triesChangeMeta) {
        res.status(403);
        return next(
          new Error('Forbidden: employees can only update task progress status.')
        );
      }
    }

    const previousStatus = task.status;
    const previousPriority = task.priority;
    const previousDueDate = task.dueDate;
    const previousAssigneeId = task.assignedTo ? String(task.assignedTo) : '';
    const previousAssigneeName = task.assignedEmployee;

    if (title !== undefined) task.title = String(title).trim();
    if (description !== undefined) task.description = String(description).trim();
    if (requesterRole !== 'Employee') {
      if (assignedTo !== undefined || assignedEmployee !== undefined) {
        const resolved = await resolveAssignedUser({ assignedTo, assignedEmployee });
        if (resolved) {
          task.assignedEmployee = resolved.assignedEmployee;
          task.assignedTo = resolved.assignedTo;
        }
      }
      if (managerId !== undefined && requesterRole === 'Admin') {
        task.managerId =
          managerId && mongoose.isValidObjectId(managerId) ? managerId : null;
      }
      if (team !== undefined || project !== undefined) {
        const nextTeamId =
          team !== undefined
            ? team && String(team).trim() !== ''
              ? String(team).trim()
              : null
            : undefined;
        const nextProjectId =
          project !== undefined
            ? project && String(project).trim() !== ''
              ? String(project).trim()
              : null
            : undefined;
        const refValidation = await validateTaskTeamAndProjectRefs({
          teamId: nextTeamId,
          projectId: nextProjectId,
          user: req.user,
        });
        if (refValidation.error) {
          res.status(refValidation.error.status);
          return next(new Error(refValidation.error.message));
        }
        if (team !== undefined) {
          task.team = refValidation.validTeamId;
        }
        if (project !== undefined) {
          task.project = refValidation.validProjectId;
        }
      }
    }
    if (priority !== undefined) task.priority = priority;
    if (dueDate !== undefined) task.dueDate = dueDate;

    if (status !== undefined) {
      task.status = status;
      task.completed = status === 'Completed';
    } else if (completed !== undefined) {
      task.completed = Boolean(completed);
      task.status = task.completed ? 'Completed' : 'Pending';
    }

    const updated = await task.save();
    const payload = formatTask(updated);

    const extraIds = previousAssigneeId ? [previousAssigneeId] : [];
    const context = await getTaskNotificationContext(updated, extraIds);

    emitRealtimeEvent(req.app, context.broadcastRooms, 'task:updated', payload);

    const events = [];
    const nextAssigneeId = updated.assignedTo ? String(updated.assignedTo) : '';
    if (
      nextAssigneeId !== previousAssigneeId ||
      updated.assignedEmployee !== previousAssigneeName
    ) {
      events.push({
        type: 'task.assigned',
        message: `${req.user.fullName} assigned task "${updated.title}" to ${updated.assignedEmployee}.`,
        targetUser: updated.assignedTo || null,
      });
    }
    if (updated.status !== previousStatus) {
      events.push({
        type: 'task.status_changed',
        message: `${req.user.fullName} updated "${updated.title}" status from ${previousStatus} to ${updated.status}.`,
        metadata: { previousStatus, nextStatus: updated.status },
      });
    }
    if (updated.priority !== previousPriority) {
      events.push({
        type: 'task.priority_changed',
        message: `${req.user.fullName} changed "${updated.title}" priority from ${previousPriority} to ${updated.priority}.`,
        metadata: { previousPriority, nextPriority: updated.priority },
      });
    }
    if (updated.dueDate !== previousDueDate) {
      events.push({
        type: 'task.due_date_changed',
        message: `${req.user.fullName} updated "${updated.title}" due date to ${updated.dueDate}.`,
        metadata: { previousDueDate, nextDueDate: updated.dueDate },
      });
    }
    if (events.length === 0) {
      events.push({
        type: 'task.updated',
        message: `${req.user.fullName} updated task "${updated.title}".`,
      });
    }

    for (const evt of events) {
      await recordAndBroadcastActivity({
        app: req.app,
        type: evt.type,
        category: 'Task',
        message: evt.message,
        performedBy: req.user._id,
        performedByName: req.user.fullName,
        targetUser: evt.targetUser || updated.assignedTo || null,
        targetUsers: context.targetUsers,
        targetTeam: context.targetTeam,
        targetTeamName: context.targetTeamName,
        targetProject: context.targetProject,
        targetTask: updated._id,
        rooms: context.rooms,
        metadata: evt.metadata || null,
      });
    }

    return res.status(200).json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function addTaskComment(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid task identifier.'));
  }

  const rawText = req.body?.text ?? req.body?.comment ?? '';
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!text) {
    res.status(400);
    return next(new Error('Comment text is required.'));
  }

  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404);
      return next(new Error('Task not found.'));
    }

    if (!isTaskPermittedForUser(task, req.user)) {
      res.status(403);
      return next(
        new Error('Forbidden: you do not have permission to comment on this task.')
      );
    }

    const authorRole = normalizeUserRole(req.user.role);
    task.comments.push({
      text,
      author: req.user._id,
      authorName: req.user.fullName,
      authorRole,
    });

    const updated = await task.save();
    const payload = formatTask(updated);
    const context = await getTaskNotificationContext(updated);

    emitRealtimeEvent(req.app, context.broadcastRooms, 'task:updated', payload);

    const preview = text.length > 80 ? `${text.slice(0, 77)}...` : text;
    await recordAndBroadcastActivity({
      app: req.app,
      type: 'task.comment_added',
      category: 'Comment',
      message: `${req.user.fullName} commented on "${updated.title}": "${preview}"`,
      performedBy: req.user._id,
      performedByName: req.user.fullName,
      targetUser: updated.assignedTo || null,
      targetUsers: context.targetUsers,
      targetTeam: context.targetTeam,
      targetTeamName: context.targetTeamName,
      targetProject: context.targetProject,
      targetTask: updated._id,
      rooms: context.rooms,
    });

    return res.status(201).json({
      message: 'Comment added.',
      task: payload,
      comment: payload.comments[payload.comments.length - 1],
    });
  } catch (err) {
    return next(err);
  }
}

export async function uploadTaskReport(req, res, next) {
  if (!req.file?.buffer) {
    res.status(400);
    return next(new Error('A report file (PDF, JPG, JPEG, or PNG) is required.'));
  }

  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid task identifier.'));
  }

  if (!req.app.locals.cloudinary && !isCloudinaryConfigured()) {
    res.status(503);
    return next(
      new Error(
        'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
      )
    );
  }

  const cloudinaryClient = req.app.locals.cloudinary || cloudinaryDefault;
  let uploadedAsset;

  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404);
      return next(new Error('Task not found.'));
    }

    if (!isTaskPermittedForUser(task, req.user)) {
      res.status(403);
      return next(
        new Error('Forbidden: you do not have permission to attach reports to this task.')
      );
    }

    uploadedAsset = await uploadReportToCloudinary(cloudinaryClient, req.file);
    const previousReport = task.reportFile;
    task.reportFile = {
      originalName: req.file.originalname,
      publicId: uploadedAsset.publicId,
      resourceType: uploadedAsset.resourceType,
      mimeType: req.file.mimetype,
      size: req.file.size,
      url: uploadedAsset.url,
      uploadedAt: new Date(),
    };

    let updated;
    try {
      updated = await task.save();
    } catch (err) {
      await removeReportAsset(cloudinaryClient, uploadedAsset);
      throw err;
    }

    await removeReportAsset(cloudinaryClient, previousReport);

    const payload = formatTask(updated);
    const context = await getTaskNotificationContext(updated);
    emitRealtimeEvent(req.app, context.broadcastRooms, 'task:updated', payload);

    await recordAndBroadcastActivity({
      app: req.app,
      type: 'task.updated',
      category: 'Task',
      message: `${req.user.fullName} uploaded completion report "${req.file.originalname}" for "${updated.title}".`,
      performedBy: req.user._id,
      performedByName: req.user.fullName,
      targetUser: updated.assignedTo || null,
      targetUsers: context.targetUsers,
      targetTeam: context.targetTeam,
      targetTeamName: context.targetTeamName,
      targetProject: context.targetProject,
      targetTask: updated._id,
      rooms: context.rooms,
    });

    return res.status(200).json({
      message: 'Task report uploaded successfully.',
      task: payload,
    });
  } catch (err) {
    if (/invalid signature/i.test(err.message || '')) {
      err.statusCode = 502;
      err.message =
        'Cloudinary rejected the upload signature. Verify the cloud name, API key, and API secret are from the same Cloudinary account.';
    }
    return next(err);
  }
}

export async function deleteTaskReport(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid task identifier.'));
  }

  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404);
      return next(new Error('Task not found.'));
    }

    if (!isTaskPermittedForUser(task, req.user)) {
      res.status(403);
      return next(
        new Error('Forbidden: you do not have permission to remove reports from this task.')
      );
    }

    const reportFile = task.reportFile;
    task.reportFile = null;
    const updated = await task.save();
    const cloudinaryClient = req.app.locals.cloudinary || cloudinaryDefault;
    await removeReportAsset(cloudinaryClient, reportFile);

    const payload = formatTask(updated);
    const context = await getTaskNotificationContext(updated);
    emitRealtimeEvent(req.app, context.broadcastRooms, 'task:updated', payload);

    return res.status(200).json({
      message: 'Task report removed.',
      task: payload,
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteTask(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid task identifier.'));
  }

  try {
    const deleted = await Task.findByIdAndDelete(req.params.id);
    if (!deleted) {
      res.status(404);
      return next(new Error('Task not found.'));
    }
    const cloudinaryClient = req.app.locals.cloudinary || cloudinaryDefault;
    await removeReportAsset(cloudinaryClient, deleted.reportFile);

    const context = await getTaskNotificationContext(deleted);
    emitRealtimeEvent(req.app, context.broadcastRooms, 'task:deleted', {
      id: req.params.id,
    });

    await recordAndBroadcastActivity({
      app: req.app,
      type: 'task.deleted',
      category: 'Task',
      message: `${req.user.fullName} deleted task "${deleted.title}".`,
      performedBy: req.user._id,
      performedByName: req.user.fullName,
      targetUser: deleted.assignedTo || null,
      targetUsers: context.targetUsers,
      targetTeam: context.targetTeam,
      targetTeamName: context.targetTeamName,
      targetProject: context.targetProject,
      targetTask: deleted._id,
      rooms: context.rooms,
    });

    return res.status(200).json({ message: 'Task deleted.', id: req.params.id });
  } catch (err) {
    return next(err);
  }
}
