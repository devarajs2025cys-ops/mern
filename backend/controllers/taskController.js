import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { UPLOAD_DIRECTORY } from '../config/uploadConfig.js';
import Task from '../models/Task.js';

async function safeUnlinkReport(filename) {
  if (!filename) return;
  try {
    await unlink(join(UPLOAD_DIRECTORY, filename));
  } catch {
    // Ignore missing files on disk
  }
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
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function getTasks(_req, res, next) {
  try {
    const tasks = await Task.find().sort({ createdAt: -1 });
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
      priority,
      dueDate,
      status = 'Pending',
    } = req.body ?? {};

    const task = await Task.create({
      title,
      description,
      assignedEmployee,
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

    const { status, completed, title, description, assignedEmployee, priority, dueDate } =
      req.body ?? {};

    if (title !== undefined) task.title = String(title).trim();
    if (description !== undefined) task.description = String(description).trim();
    if (assignedEmployee !== undefined) {
      task.assignedEmployee = String(assignedEmployee).trim();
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
  if (!req.file) {
    res.status(400);
    return next(new Error('A report file (PDF, JPG, JPEG, or PNG) is required.'));
  }

  if (!mongoose.isValidObjectId(req.params.id)) {
    await safeUnlinkReport(req.file.filename);
    res.status(400);
    return next(new Error('Invalid task identifier.'));
  }

  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      await safeUnlinkReport(req.file.filename);
      res.status(404);
      return next(new Error('Task not found.'));
    }

    const previousFilename = task.reportFile?.filename;
    task.reportFile = {
      originalName: req.file.originalname,
      filename: req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
      url: `/api/uploads/files/${req.file.filename}`,
      uploadedAt: new Date(),
    };

    const updated = await task.save();

    if (previousFilename && previousFilename !== req.file.filename) {
      await safeUnlinkReport(previousFilename);
    }

    return res.status(200).json({
      message: 'Task report uploaded successfully.',
      task: formatTask(updated),
    });
  } catch (err) {
    await safeUnlinkReport(req.file.filename);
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

    const filename = task.reportFile?.filename;
    task.reportFile = null;
    const updated = await task.save();
    await safeUnlinkReport(filename);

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
    await safeUnlinkReport(deleted.reportFile?.filename);
    return res.status(200).json({ message: 'Task deleted.', id: req.params.id });
  } catch (err) {
    return next(err);
  }
}
