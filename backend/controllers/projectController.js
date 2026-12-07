import mongoose from 'mongoose';
import { syncUsersRoom } from '../config/socketConfig.js';
import Project from '../models/Project.js';
import Team from '../models/Team.js';
import { normalizeUserRole } from '../models/User.js';
import {
  emitRealtimeEvent,
  recordAndBroadcastActivity,
  uniqueObjectIds,
} from '../services/activityService.js';

function formatProject(doc) {
  const formatMember = (m) =>
    m && typeof m === 'object' && m.fullName
      ? {
          id: String(m._id),
          fullName: m.fullName,
          email: m.email,
          role: normalizeUserRole(m.role),
        }
      : { id: String(m) };

  return {
    id: String(doc._id),
    _id: String(doc._id),
    name: doc.name,
    description: doc.description || '',
    status: doc.status,
    team:
      doc.team && typeof doc.team === 'object' && doc.team.name
        ? { id: String(doc.team._id), name: doc.team.name }
        : doc.team
          ? String(doc.team)
          : null,
    members: Array.isArray(doc.members) ? doc.members.map(formatMember) : [],
    managerId: doc.managerId ? String(doc.managerId) : null,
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
  return (
    String(project.createdBy) === userId ||
    String(project.managerId || '') === userId
  );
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
      .sort({ createdAt: -1 });

    return res.status(200).json(projects.map(formatProject));
  } catch (err) {
    return next(err);
  }
}

export async function createProject(req, res, next) {
  try {
    const {
      name,
      description = '',
      status = 'Planning',
      team: teamId = null,
      members = [],
      managerId = null,
    } = req.body ?? {};

    if (!name || !String(name).trim()) {
      res.status(400);
      return next(new Error('Project name is required.'));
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
      status,
      team: team?._id || null,
      members: recipients,
      managerId: resolvedManagerId,
      createdBy: req.user._id,
    });

    await project.populate([
      { path: 'team', select: 'name' },
      { path: 'members', select: 'fullName email role' },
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

    const { name, description, status, team: teamId, members } = req.body ?? {};
    if (name !== undefined) project.name = String(name).trim();
    if (description !== undefined) project.description = String(description).trim();
    if (status !== undefined) project.status = status;

    let teamDoc = null;
    if (teamId !== undefined || Array.isArray(members)) {
      const targetTeamId = teamId !== undefined ? teamId : project.team;
      const targetMembers = Array.isArray(members) ? members : project.members;
      const resolved = await resolveProjectTeamContext(targetTeamId, targetMembers);
      teamDoc = resolved.team;
      project.team = resolved.team?._id || null;
      project.members = resolved.memberIds;
    } else if (project.team) {
      teamDoc = await Team.findById(project.team).select('name members lead').lean();
    }

    const updated = await project.save();
    await updated.populate([
      { path: 'team', select: 'name' },
      { path: 'members', select: 'fullName email role' },
    ]);

    const nextMemberIds = uniqueObjectIds([
      ...updated.members.map((m) => m._id),
      ...(teamDoc?.members || []),
      ...(teamDoc?.lead ? [teamDoc.lead] : []),
      ...(updated.managerId ? [updated.managerId] : []),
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

    const payload = formatProject(updated);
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
