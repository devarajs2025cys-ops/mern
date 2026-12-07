import mongoose from 'mongoose';
import { syncUsersRoom } from '../config/socketConfig.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Team from '../models/Team.js';
import { normalizeUserRole } from '../models/User.js';
import {
  emitRealtimeEvent,
  recordAndBroadcastActivity,
  uniqueObjectIds,
} from '../services/activityService.js';

function validateProjectDates(startDate, endDate) {
  if (startDate && Number.isNaN(Date.parse(startDate))) {
    return 'Please provide a valid project start date.';
  }
  if (endDate && Number.isNaN(Date.parse(endDate))) {
    return 'Please provide a valid project end date.';
  }
  if (startDate && endDate && Date.parse(endDate) < Date.parse(startDate)) {
    return 'End date must be on or after the start date.';
  }
  return '';
}

async function computeProjectTaskStats(projectDocs) {
  const statsMap = new Map();
  if (!Array.isArray(projectDocs) || projectDocs.length === 0) return statsMap;

  const projectIds = projectDocs.map((p) => p._id);
  const tasks = await Task.find({ project: { $in: projectIds } })
    .select('project status completed')
    .lean();

  const counts = new Map();
  for (const t of tasks) {
    const key = String(t.project);
    const entry = counts.get(key) || { total: 0, completed: 0 };
    entry.total += 1;
    if (t.completed === true || t.status === 'Completed') {
      entry.completed += 1;
    }
    counts.set(key, entry);
  }

  for (const project of projectDocs) {
    const key = String(project._id);
    const entry = counts.get(key) || { total: 0, completed: 0 };
    const progressPercent =
      entry.total > 0
        ? Math.round((entry.completed / entry.total) * 100)
        : project.status === 'Completed'
          ? 100
          : 0;
    statsMap.set(key, {
      total: entry.total,
      completed: entry.completed,
      progressPercent,
    });
  }

  return statsMap;
}

function formatProject(doc, taskStats = null) {
  const formatMember = (m) =>
    m && typeof m === 'object' && m.fullName
      ? {
          id: String(m._id),
          fullName: m.fullName,
          email: m.email,
          role: normalizeUserRole(m.role),
        }
      : { id: String(m) };

  const computedStats = taskStats || {
    total: 0,
    completed: 0,
    progressPercent: doc.status === 'Completed' ? 100 : 0,
  };

  return {
    id: String(doc._id),
    _id: String(doc._id),
    name: doc.name,
    description: doc.description || '',
    startDate: doc.startDate || '',
    endDate: doc.endDate || '',
    status: doc.status,
    team:
      doc.team && typeof doc.team === 'object' && doc.team.name
        ? { id: String(doc.team._id), name: doc.team.name }
        : doc.team
          ? String(doc.team)
          : null,
    members: Array.isArray(doc.members) ? doc.members.map(formatMember) : [],
    managerId:
      doc.managerId && typeof doc.managerId === 'object' && doc.managerId._id
        ? String(doc.managerId._id)
        : doc.managerId
          ? String(doc.managerId)
          : null,
    manager:
      doc.managerId && typeof doc.managerId === 'object' && doc.managerId.fullName
        ? formatMember(doc.managerId)
        : null,
    taskStats: computedStats,
    createdBy: doc.createdBy ? String(doc.createdBy) : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function canManageProject(project, user) {
  const role = normalizeUserRole(user?.role);
  if (role === 'Admin') return true;
  if (role !== 'Manager') return false;
  const userId = String(user._id);
  const mgrId = project.managerId?._id
    ? String(project.managerId._id)
    : project.managerId
      ? String(project.managerId)
      : '';
  return String(project.createdBy) === userId || mgrId === userId;
}

function canViewProject(project, user, teamDoc = null) {
  const role = normalizeUserRole(user?.role);
  if (role === 'Admin') return true;
  const userId = String(user?._id || '');
  const mgrId = project.managerId?._id
    ? String(project.managerId._id)
    : project.managerId
      ? String(project.managerId)
      : '';
  const isDirectMember =
    Array.isArray(project.members) &&
    project.members.some((m) => String(m?._id || m) === userId);
  const isTeamMember =
    teamDoc &&
    ((Array.isArray(teamDoc.members) &&
      teamDoc.members.some((m) => String(m?._id || m) === userId)) ||
      String(teamDoc.lead?._id || teamDoc.lead || '') === userId);

  if (role === 'Manager') {
    return (
      String(project.createdBy) === userId ||
      mgrId === userId ||
      isDirectMember ||
      isTeamMember
    );
  }
  return isDirectMember || isTeamMember;
}

async function resolveProjectTeamContext(teamId, rawMembers = []) {
  const validMembers = (Array.isArray(rawMembers) ? rawMembers : []).filter((id) =>
    mongoose.isValidObjectId(id)
  );
  if (!teamId || !mongoose.isValidObjectId(teamId)) {
    return { team: null, memberIds: uniqueObjectIds(validMembers) };
  }
  const team = await Team.findById(teamId).select('name members lead').lean();
  const teamMemberIds = team
    ? [...(team.members || []), ...(team.lead ? [team.lead] : [])]
    : [];
  return {
    team: team || null,
    memberIds: uniqueObjectIds([...validMembers, ...teamMemberIds]),
  };
}

export async function getProjects(req, res, next) {
  try {
    const role = normalizeUserRole(req.user?.role);
    let filter = {};

    if (role === 'Manager') {
      filter = {
        $or: [
          { createdBy: req.user._id },
          { managerId: req.user._id },
          { members: req.user._id },
        ],
      };
    } else if (role !== 'Admin') {
      const teams = await Team.find({
        $or: [{ members: req.user._id }, { lead: req.user._id }],
      })
        .select('_id')
        .lean();
      const teamIds = teams.map((t) => t._id);
      filter = {
        $or: [
          { members: req.user._id },
          ...(teamIds.length > 0 ? [{ team: { $in: teamIds } }] : []),
        ],
      };
    }

    const projects = await Project.find(filter)
      .populate('team', 'name')
      .populate('members', 'fullName email role')
      .populate('managerId', 'fullName email role')
      .sort({ createdAt: -1 });

    const statsByProject = await computeProjectTaskStats(projects);

    return res
      .status(200)
      .json(projects.map((p) => formatProject(p, statsByProject.get(String(p._id)))));
  } catch (err) {
    return next(err);
  }
}

export async function getProjectById(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid project identifier.'));
  }

  try {
    const project = await Project.findById(req.params.id)
      .populate('team', 'name')
      .populate('members', 'fullName email role')
      .populate('managerId', 'fullName email role');

    if (!project) {
      res.status(404);
      return next(new Error('Project not found.'));
    }

    const teamDoc = project.team?._id
      ? await Team.findById(project.team._id).select('members lead').lean()
      : null;

    if (!canViewProject(project, req.user, teamDoc)) {
      res.status(403);
      return next(new Error('Forbidden: you do not have access to this project.'));
    }

    const [statsByProject, tasks] = await Promise.all([
      computeProjectTaskStats([project]),
      Task.find({ project: project._id })
        .select('title priority status assignedEmployee dueDate completed')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    return res.status(200).json({
      ...formatProject(project, statsByProject.get(String(project._id))),
      tasks: tasks.map((task) => ({
        id: String(task._id),
        _id: String(task._id),
        title: task.title,
        priority: task.priority,
        status: task.status,
        assignedEmployee: task.assignedEmployee,
        dueDate: task.dueDate,
        completed: task.completed === true || task.status === 'Completed',
      })),
    });
  } catch (err) {
    return next(err);
  }
}

export async function createProject(req, res, next) {
  try {
    const {
      name,
      description = '',
      startDate = '',
      endDate = '',
      status = 'Planning',
      team: teamId = null,
      members = [],
      managerId = null,
    } = req.body ?? {};

    if (!name || !String(name).trim()) {
      res.status(400);
      return next(new Error('Project name is required.'));
    }

    const cleanStartDate = String(startDate || '').trim();
    const cleanEndDate = String(endDate || '').trim();
    const dateError = validateProjectDates(cleanStartDate, cleanEndDate);
    if (dateError) {
      res.status(400);
      return next(new Error(dateError));
    }

    const { team, memberIds } = await resolveProjectTeamContext(teamId, members);
    const requesterRole = normalizeUserRole(req.user?.role);
    const resolvedManagerId =
      requesterRole === 'Manager'
        ? req.user._id
        : managerId && mongoose.isValidObjectId(managerId)
          ? managerId
          : null;

    const recipients = uniqueObjectIds([
      ...memberIds,
      ...(resolvedManagerId ? [resolvedManagerId] : []),
    ]);

    const project = await Project.create({
      name: String(name).trim(),
      description: String(description || '').trim(),
      startDate: cleanStartDate,
      endDate: cleanEndDate,
      status,
      team: team?._id || null,
      members: recipients,
      managerId: resolvedManagerId,
      createdBy: req.user._id,
    });

    await project.populate([
      { path: 'team', select: 'name' },
      { path: 'members', select: 'fullName email role' },
      { path: 'managerId', select: 'fullName email role' },
    ]);

    const room = `project:${String(project._id)}`;
    syncUsersRoom(req.app.get('io'), recipients, room, 'join');

    const payload = formatProject(project);
    emitRealtimeEvent(
      req.app,
      ['role:Admin', room, ...(team ? [`team:${String(team._id)}`] : [])],
      'project:created',
      payload
    );

    await recordAndBroadcastActivity({
      app: req.app,
      type: 'project.created',
      category: 'Project',
      message: `${req.user.fullName} created project "${project.name}" (${project.status}).`,
      performedBy: req.user._id,
      performedByName: req.user.fullName,
      targetUsers: recipients,
      targetTeam: team?._id || null,
      targetTeamName: team?.name || '',
      targetProject: project._id,
      rooms: [room, ...(team ? [`team:${String(team._id)}`] : [])],
    });

    return res.status(201).json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function updateProject(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid project identifier.'));
  }

  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      res.status(404);
      return next(new Error('Project not found.'));
    }

    if (!canManageProject(project, req.user)) {
      res.status(403);
      return next(
        new Error('Forbidden: you do not have permission to update this project.')
      );
    }

    const previousStatus = project.status;
    const previousMemberIds = uniqueObjectIds(project.members);

    const {
      name,
      description,
      startDate,
      endDate,
      status,
      managerId,
      team: teamId,
      members,
    } = req.body ?? {};
    if (name !== undefined) project.name = String(name).trim();
    if (description !== undefined) project.description = String(description).trim();
    if (startDate !== undefined) project.startDate = String(startDate || '').trim();
    if (endDate !== undefined) project.endDate = String(endDate || '').trim();

    const dateError = validateProjectDates(project.startDate, project.endDate);
    if (dateError) {
      res.status(400);
      return next(new Error(dateError));
    }

    if (status !== undefined) project.status = status;
    if (
      managerId !== undefined &&
      normalizeUserRole(req.user?.role) === 'Admin'
    ) {
      project.managerId =
        managerId && mongoose.isValidObjectId(managerId) ? managerId : null;
    }

    let teamDoc = null;
    if (teamId !== undefined || Array.isArray(members)) {
      const targetTeamId = teamId !== undefined ? teamId : project.team;
      const targetMembers = Array.isArray(members) ? members : project.members;
      const resolved = await resolveProjectTeamContext(targetTeamId, targetMembers);
      teamDoc = resolved.team;
      project.team = resolved.team?._id || null;
      project.members = uniqueObjectIds([
        ...resolved.memberIds,
        ...(project.managerId ? [project.managerId] : []),
      ]);
    } else {
      if (project.managerId) {
        project.members = uniqueObjectIds([
          ...(project.members || []),
          project.managerId,
        ]);
      }
      if (project.team) {
        teamDoc = await Team.findById(project.team).select('name members lead').lean();
      }
    }

    const updated = await project.save();
    await updated.populate([
      { path: 'team', select: 'name' },
      { path: 'members', select: 'fullName email role' },
      { path: 'managerId', select: 'fullName email role' },
    ]);

    const nextMemberIds = uniqueObjectIds([
      ...updated.members.map((m) => m._id),
      ...(teamDoc?.members || []),
      ...(teamDoc?.lead ? [teamDoc.lead] : []),
      ...(updated.managerId?._id ? [updated.managerId._id] : updated.managerId ? [updated.managerId] : []),
    ]);

    const room = `project:${String(updated._id)}`;
    const io = req.app.get('io');
    const addedIds = nextMemberIds.filter((id) => !previousMemberIds.includes(id));
    if (addedIds.length > 0) syncUsersRoom(io, addedIds, room, 'join');

    const statusChanged = status !== undefined && status !== previousStatus;
    const activityType = statusChanged ? 'project.status_changed' : 'project.updated';
    const message = statusChanged
      ? `${req.user.fullName} changed project "${updated.name}" status from ${previousStatus} to ${updated.status}.`
      : `${req.user.fullName} updated project "${updated.name}".`;

    const notifyIds = uniqueObjectIds([...previousMemberIds, ...nextMemberIds]);
    await recordAndBroadcastActivity({
      app: req.app,
      type: activityType,
      category: 'Project',
      message,
      performedBy: req.user._id,
      performedByName: req.user.fullName,
      targetUsers: notifyIds,
      targetTeam: teamDoc?._id || null,
      targetTeamName: teamDoc?.name || '',
      targetProject: updated._id,
      rooms: [room, ...(teamDoc ? [`team:${String(teamDoc._id)}`] : [])],
      metadata: statusChanged
        ? { previousStatus, nextStatus: updated.status }
        : null,
    });

    const statsByProject = await computeProjectTaskStats([updated]);
    const payload = formatProject(updated, statsByProject.get(String(updated._id)));
    emitRealtimeEvent(
      req.app,
      ['role:Admin', room, ...(teamDoc ? [`team:${String(teamDoc._id)}`] : [])],
      'project:updated',
      payload
    );

    return res.status(200).json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function deleteProject(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid project identifier.'));
  }

  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      res.status(404);
      return next(new Error('Project not found.'));
    }

    if (!canManageProject(project, req.user)) {
      res.status(403);
      return next(
        new Error('Forbidden: you do not have permission to delete this project.')
      );
    }

    const notifyIds = uniqueObjectIds([
      ...(project.members || []),
      ...(project.managerId ? [project.managerId] : []),
    ]);
    const room = `project:${String(project._id)}`;
    const projectId = String(project._id);
    const projectName = project.name;
    const teamId = project.team ? String(project.team) : '';

    await Promise.all([
      Task.updateMany({ project: project._id }, { $set: { project: null } }),
      Project.findByIdAndDelete(project._id),
    ]);

    await recordAndBroadcastActivity({
      app: req.app,
      type: 'project.deleted',
      category: 'Project',
      message: `${req.user.fullName} deleted project "${projectName}".`,
      performedBy: req.user._id,
      performedByName: req.user.fullName,
      targetUsers: notifyIds,
      targetTeam: teamId || null,
      targetProject: project._id,
      rooms: [
        room,
        ...(teamId ? [`team:${teamId}`] : []),
        ...notifyIds.map((id) => `user:${id}`),
      ],
    });

    emitRealtimeEvent(
      req.app,
      [
        'role:Admin',
        room,
        ...(teamId ? [`team:${teamId}`] : []),
        ...notifyIds.map((id) => `user:${id}`),
      ],
      'project:deleted',
      { id: projectId }
    );

    syncUsersRoom(req.app.get('io'), notifyIds, room, 'leave');

    return res.status(200).json({
      message: 'Project deleted successfully.',
      id: projectId,
    });
  } catch (err) {
    return next(err);
  }
}
