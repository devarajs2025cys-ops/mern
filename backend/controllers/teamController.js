import mongoose from 'mongoose';
import { syncUsersRoom } from '../config/socketConfig.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Team from '../models/Team.js';
import User, { normalizeUserRole } from '../models/User.js';
import {
  emitRealtimeEvent,
  recordAndBroadcastActivity,
  uniqueObjectIds,
} from '../services/activityService.js';

function formatTeam(doc) {
  const formatMember = (m) =>
    m && typeof m === 'object' && m.fullName
      ? {
          id: String(m._id),
          fullName: m.fullName,
          email: m.email,
          role: normalizeUserRole(m.role),
          isActive: m.isActive !== false,
        }
      : { id: String(m) };

  return {
    id: String(doc._id),
    _id: String(doc._id),
    name: doc.name,
    description: doc.description || '',
    lead: doc.lead?._id ? formatMember(doc.lead) : doc.lead ? String(doc.lead) : null,
    members: Array.isArray(doc.members) ? doc.members.map(formatMember) : [],
    createdBy: doc.createdBy ? String(doc.createdBy) : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function canManageTeam(team, user) {
  const role = normalizeUserRole(user?.role);
  if (role === 'Admin') return true;
  if (role !== 'Manager') return false;
  const userId = String(user._id);
  const leadId = team.lead?._id ? String(team.lead._id) : team.lead ? String(team.lead) : '';
  return String(team.createdBy) === userId || leadId === userId;
}

function canViewTeam(team, user) {
  const role = normalizeUserRole(user?.role);
  if (role === 'Admin') return true;
  const userId = String(user?._id || '');
  const leadId = team.lead?._id ? String(team.lead._id) : team.lead ? String(team.lead) : '';
  const isMember =
    Array.isArray(team.members) &&
    team.members.some((m) => String(m?._id || m) === userId);
  if (role === 'Manager') {
    return String(team.createdBy) === userId || leadId === userId || isMember;
  }
  return leadId === userId || isMember;
}

export async function getTeams(req, res, next) {
  try {
    const role = normalizeUserRole(req.user?.role);
    let filter = {};
    if (role === 'Manager') {
      filter = {
        $or: [
          { createdBy: req.user._id },
          { lead: req.user._id },
          { members: req.user._id },
        ],
      };
    } else if (role !== 'Admin') {
      filter = {
        $or: [{ members: req.user._id }, { lead: req.user._id }],
      };
    }

    const teams = await Team.find(filter)
      .populate('lead', 'fullName email role isActive')
      .populate('members', 'fullName email role isActive')
      .sort({ createdAt: -1 });

    return res.status(200).json(teams.map(formatTeam));
  } catch (err) {
    return next(err);
  }
}

export async function createTeam(req, res, next) {
  try {
    const { name, description = '', lead = null, members = [] } = req.body ?? {};
    if (!name || !String(name).trim()) {
      res.status(400);
      return next(new Error('Team name is required.'));
    }

    const validMembers = (Array.isArray(members) ? members : []).filter((id) =>
      mongoose.isValidObjectId(id)
    );
    const validLead = lead && mongoose.isValidObjectId(lead) ? lead : null;
    const memberIds = uniqueObjectIds([
      ...validMembers,
      ...(validLead ? [validLead] : []),
      req.user._id,
    ]);

    const team = await Team.create({
      name: String(name).trim(),
      description: String(description || '').trim(),
      lead: validLead,
      members: memberIds,
      createdBy: req.user._id,
    });

    await team.populate([
      { path: 'lead', select: 'fullName email role isActive' },
      { path: 'members', select: 'fullName email role isActive' },
    ]);

    const room = `team:${String(team._id)}`;
    const io = req.app.get('io');
    syncUsersRoom(io, memberIds, room, 'join');

    const payload = formatTeam(team);
    emitRealtimeEvent(req.app, ['role:Admin', room], 'team:created', payload);

    await recordAndBroadcastActivity({
      app: req.app,
      type: 'team.created',
      category: 'Team',
      message: `${req.user.fullName} created team "${team.name}".`,
      performedBy: req.user._id,
      performedByName: req.user.fullName,
      targetUsers: memberIds,
      targetTeam: team._id,
      targetTeamName: team.name,
      rooms: [room],
    });

    return res.status(201).json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function updateTeam(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid team identifier.'));
  }

  try {
    const team = await Team.findById(req.params.id);
    if (!team) {
      res.status(404);
      return next(new Error('Team not found.'));
    }

    if (!canManageTeam(team, req.user)) {
      res.status(403);
      return next(new Error('Forbidden: you do not have permission to update this team.'));
    }

    const previousMemberIds = uniqueObjectIds([
      ...team.members,
      ...(team.lead ? [team.lead] : []),
    ]);

    const { name, description, lead, members } = req.body ?? {};
    if (name !== undefined) team.name = String(name).trim();
    if (description !== undefined) team.description = String(description).trim();
    if (lead !== undefined) {
      team.lead = lead && mongoose.isValidObjectId(lead) ? lead : null;
    }
    if (Array.isArray(members)) {
      const validIds = members.filter((id) => mongoose.isValidObjectId(id));
      team.members = uniqueObjectIds([
        ...validIds,
        ...(team.lead ? [team.lead] : []),
      ]);
    }

    const updated = await team.save();
    await updated.populate([
      { path: 'lead', select: 'fullName email role isActive' },
      { path: 'members', select: 'fullName email role isActive' },
    ]);

    const nextMemberIds = uniqueObjectIds([
      ...updated.members.map((m) => m._id),
      ...(updated.lead ? [updated.lead._id] : []),
    ]);

    const room = `team:${String(updated._id)}`;
    const io = req.app.get('io');
    const addedIds = nextMemberIds.filter((id) => !previousMemberIds.includes(id));
    const removedIds = previousMemberIds.filter((id) => !nextMemberIds.includes(id));
    if (addedIds.length > 0) syncUsersRoom(io, addedIds, room, 'join');

    const notifyIds = uniqueObjectIds([...previousMemberIds, ...nextMemberIds]);
    await recordAndBroadcastActivity({
      app: req.app,
      type: 'team.updated',
      category: 'Team',
      message: `${req.user.fullName} updated team "${updated.name}".`,
      performedBy: req.user._id,
      performedByName: req.user.fullName,
      targetUsers: notifyIds,
      targetTeam: updated._id,
      targetTeamName: updated.name,
      rooms: [room, ...notifyIds.map((id) => `user:${id}`)],
    });

    if (removedIds.length > 0) syncUsersRoom(io, removedIds, room, 'leave');

    const payload = formatTeam(updated);
    emitRealtimeEvent(
      req.app,
      ['role:Admin', room, ...notifyIds.map((id) => `user:${id}`)],
      'team:updated',
      payload
    );

    return res.status(200).json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function addTeamMember(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid team identifier.'));
  }

  const { userId } = req.body ?? {};
  if (!userId || !mongoose.isValidObjectId(userId)) {
    res.status(400);
    return next(new Error('A valid userId is required.'));
  }

  try {
    const [team, member] = await Promise.all([
      Team.findById(req.params.id),
      User.findById(userId).select('fullName email role isActive'),
    ]);

    if (!team) {
      res.status(404);
      return next(new Error('Team not found.'));
    }
    if (!member) {
      res.status(404);
      return next(new Error('User not found.'));
    }
    if (!canManageTeam(team, req.user)) {
      res.status(403);
      return next(new Error('Forbidden: you do not have permission to update this team.'));
    }

    const alreadyMember = team.members.some(
      (existingId) => String(existingId) === String(member._id)
    );
    if (alreadyMember) {
      res.status(409);
      return next(new Error('User is already a member of this team.'));
    }

    const updatedIds = uniqueObjectIds([...team.members, member._id]);
    team.members = updatedIds;
    const saved = await team.save();
    await saved.populate([
      { path: 'lead', select: 'fullName email role isActive' },
      { path: 'members', select: 'fullName email role isActive' },
    ]);

    const room = `team:${String(saved._id)}`;
    syncUsersRoom(req.app.get('io'), [member._id], room, 'join');

    const payload = formatTeam(saved);
    emitRealtimeEvent(req.app, ['role:Admin', room], 'team:updated', payload);

    await recordAndBroadcastActivity({
      app: req.app,
      type: 'team.member_added',
      category: 'Team',
      message: `${req.user.fullName} added ${member.fullName} to team "${saved.name}".`,
      performedBy: req.user._id,
      performedByName: req.user.fullName,
      targetUser: member._id,
      targetUsers: updatedIds,
      targetTeam: saved._id,
      targetTeamName: saved.name,
      rooms: [room],
    });

    return res.status(200).json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function removeTeamMember(req, res, next) {
  if (
    !mongoose.isValidObjectId(req.params.id) ||
    !mongoose.isValidObjectId(req.params.userId)
  ) {
    res.status(400);
    return next(new Error('Invalid team or user identifier.'));
  }

  try {
    const [team, removedUser] = await Promise.all([
      Team.findById(req.params.id),
      User.findById(req.params.userId).select('fullName'),
    ]);

    if (!team) {
      res.status(404);
      return next(new Error('Team not found.'));
    }
    if (!canManageTeam(team, req.user)) {
      res.status(403);
      return next(new Error('Forbidden: you do not have permission to update this team.'));
    }

    const targetUserId = String(req.params.userId);
    const previousMembers = uniqueObjectIds([...team.members, targetUserId]);
    team.members = team.members.filter((m) => String(m) !== targetUserId);
    if (team.lead && String(team.lead) === targetUserId) {
      team.lead = null;
    }

    const saved = await team.save();
    await saved.populate([
      { path: 'lead', select: 'fullName email role isActive' },
      { path: 'members', select: 'fullName email role isActive' },
    ]);

    const room = `team:${String(saved._id)}`;
    const memberLabel = removedUser?.fullName || 'a member';

    await recordAndBroadcastActivity({
      app: req.app,
      type: 'team.member_removed',
      category: 'Team',
      message: `${req.user.fullName} removed ${memberLabel} from team "${saved.name}".`,
      performedBy: req.user._id,
      performedByName: req.user.fullName,
      targetUser: removedUser?._id || targetUserId,
      targetUsers: previousMembers,
      targetTeam: saved._id,
      targetTeamName: saved.name,
      rooms: [room, `user:${targetUserId}`],
    });

    syncUsersRoom(req.app.get('io'), [targetUserId], room, 'leave');

    const payload = formatTeam(saved);
    emitRealtimeEvent(
      req.app,
      ['role:Admin', room, `user:${targetUserId}`],
      'team:updated',
      payload
    );

    return res.status(200).json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function getTeamById(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid team identifier.'));
  }

  try {
    const team = await Team.findById(req.params.id)
      .populate('lead', 'fullName email role isActive')
      .populate('members', 'fullName email role isActive');

    if (!team) {
      res.status(404);
      return next(new Error('Team not found.'));
    }

    if (!canViewTeam(team, req.user)) {
      res.status(403);
      return next(new Error('Forbidden: you do not have access to this team.'));
    }

    const projects = await Project.find({ team: team._id })
      .select('name description status startDate endDate')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      ...formatTeam(team),
      projects: projects.map((project) => ({
        id: String(project._id),
        _id: String(project._id),
        name: project.name,
        description: project.description || '',
        status: project.status,
        startDate: project.startDate || '',
        endDate: project.endDate || '',
      })),
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteTeam(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    return next(new Error('Invalid team identifier.'));
  }

  try {
    const team = await Team.findById(req.params.id);
    if (!team) {
      res.status(404);
      return next(new Error('Team not found.'));
    }

    const memberIds = uniqueObjectIds([
      ...(team.members || []),
      ...(team.lead ? [team.lead] : []),
    ]);
    const room = `team:${String(team._id)}`;
    const teamName = team.name;
    const teamId = String(team._id);

    await Promise.all([
      Project.updateMany({ team: team._id }, { $set: { team: null } }),
      Task.updateMany({ team: team._id }, { $set: { team: null } }),
      Team.findByIdAndDelete(team._id),
    ]);

    await recordAndBroadcastActivity({
      app: req.app,
      type: 'team.deleted',
      category: 'Team',
      message: `${req.user.fullName} deleted team "${teamName}".`,
      performedBy: req.user._id,
      performedByName: req.user.fullName,
      targetUsers: memberIds,
      targetTeam: team._id,
      targetTeamName: teamName,
      rooms: [room, ...memberIds.map((id) => `user:${id}`)],
    });

    emitRealtimeEvent(
      req.app,
      ['role:Admin', room, ...memberIds.map((id) => `user:${id}`)],
      'team:deleted',
      { id: teamId }
    );

    syncUsersRoom(req.app.get('io'), memberIds, room, 'leave');

    return res.status(200).json({
      message: 'Team deleted successfully.',
      id: teamId,
    });
  } catch (err) {
    return next(err);
  }
}
