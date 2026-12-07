import { unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { extname, join } from 'node:path';
import mongoose from 'mongoose';
import cloudinaryDefault, { isCloudinaryConfigured } from '../config/cloudinaryConfig.js';
import { UPLOAD_DIRECTORY } from '../config/uploadConfig.js';
import Task from '../models/Task.js';
import User, { normalizeUserRole } from '../models/User.js';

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
    id: doc._id,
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
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function getTasks(req, res, next) {
  try {
    const role = normalizeUserRole(req.user?.role);
    let filter;

    if (role === 'Admin') {
      filter = {};
    } else if (role === 'Manager') {
      filter = {
        $or: [
          ...buildAssigneeFilters(req.user),
          { createdBy: req.user._id },
          { managerId: req.user._id },
        ],
      };
    } else if (role === 'Employee') {
      filter = { $or: buildAssigneeFilters(req.user) };
    } else {
      res.status(403);
      return next(new Error('Forbidden: unrecognized account role.'));
    }

    const tasks = await Task.find(filter).sort({ createdAt: -1 });
    return res.status(200).json(tasks.map(formatTask));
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

    const task = await Task.create({
      title,
      description,
      assignedEmployee: resolvedAssignment?.assignedEmployee ?? assignedEmployee,
      assignedTo: resolvedAssignment?.assignedTo ?? null,
      managerId: resolvedManagerId,
      createdBy: req.user._id,
      priority,
      dueDate,
      status,
      completed: status === 'Completed',
    });

    return res.status(201).json(formatTask(task));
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
        (dueDate !== undefined && dueDate !== task.dueDate);

      if (triesReassignName || triesReassignId || triesChangeManager || triesChangeMeta) {
        res.status(403);
        return next(
          new Error('Forbidden: employees can only update task progress status.')
        );
      }
    }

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
    return res.status(200).json(formatTask(updated));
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
    return res.status(200).json({
      message: 'Task report uploaded successfully.',
      task: formatTask(updated),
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

    return res.status(200).json({
      message: 'Task report removed.',
      task: formatTask(updated),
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
    return res.status(200).json({ message: 'Task deleted.', id: req.params.id });
  } catch (err) {
    return next(err);
  }
}
