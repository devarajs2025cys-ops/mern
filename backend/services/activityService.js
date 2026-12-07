import Activity from '../models/Activity.js';

export function uniqueObjectIds(ids = []) {
  const seen = new Set();
  const result = [];
  for (const id of ids) {
    if (!id) continue;
    const key = String(id);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(key);
  }
  return result;
}

export function formatActivity(doc, viewerId = null) {
  const readList = Array.isArray(doc.readBy) ? doc.readBy.map(String) : [];
  const viewerKey = viewerId ? String(viewerId) : null;

  return {
    id: String(doc._id),
    _id: String(doc._id),
    type: doc.type,
    category: doc.category,
    message: doc.message,
    performedBy: doc.performedBy?._id ? String(doc.performedBy._id) : String(doc.performedBy),
    performedByName: doc.performedByName || doc.performedBy?.fullName || '',
    targetUser: doc.targetUser ? String(doc.targetUser) : null,
    targetUsers: Array.isArray(doc.targetUsers) ? doc.targetUsers.map(String) : [],
    targetTeam: doc.targetTeam ? String(doc.targetTeam) : null,
    targetTeamName: doc.targetTeamName || '',
    targetProject: doc.targetProject ? String(doc.targetProject) : null,
    targetTask: doc.targetTask ? String(doc.targetTask) : null,
    metadata: doc.metadata || null,
    timestamp: doc.timestamp || doc.createdAt,
    read: viewerKey ? readList.includes(viewerKey) : false,
  };
}

/**
 * Persists an Activity record in MongoDB and broadcasts deduplicated Socket.IO events.
 */
export async function recordAndBroadcastActivity({
  app,
  io,
  type,
  category,
  message,
  performedBy,
  performedByName = '',
  targetUser = null,
  targetUsers = [],
  targetTeam = null,
  targetTeamName = '',
  targetProject = null,
  targetTask = null,
  rooms = [],
  feedRooms = [],
  metadata = null,
  excludeActorFromNotifications = true,
}) {
  const actorId = performedBy ? String(performedBy) : '';
  const allTargets = uniqueObjectIds([targetUser, ...targetUsers]);
  const notificationRecipients = excludeActorFromNotifications
    ? allTargets.filter((id) => id !== actorId)
    : allTargets;

  const doc = await Activity.create({
    type,
    category,
    message,
    performedBy,
    performedByName,
    targetUser: targetUser || notificationRecipients[0] || null,
    targetUsers: notificationRecipients,
    targetTeam: targetTeam || null,
    targetTeamName,
    targetProject: targetProject || null,
    targetTask: targetTask || null,
    readBy: actorId && excludeActorFromNotifications ? [actorId] : [],
    metadata,
    timestamp: new Date(),
  });

  const payload = formatActivity(doc);
  const socketServer = io || app?.get('io');

  if (socketServer) {
    const actorRoom = actorId ? `user:${actorId}` : '';
    const recipientRooms = uniqueObjectIds([
      ...notificationRecipients.map((id) => `user:${id}`),
      ...rooms,
    ]);

    // Single deduplicated emission across target rooms prevents duplicate client notifications.
    if (recipientRooms.length > 0) {
      let emitter = socketServer.to(recipientRooms);
      if (actorRoom && excludeActorFromNotifications) {
        emitter = emitter.except(actorRoom);
      }
      emitter.emit('notification:new', { ...payload, read: false });
    }

    const activityRooms = uniqueObjectIds([
      'role:Admin',
      ...(actorRoom ? [actorRoom] : []),
      ...recipientRooms,
      ...feedRooms,
    ]);
    if (activityRooms.length > 0) {
      socketServer.to(activityRooms).emit('activity:new', payload);
    }
  }

  return payload;
}

export function emitRealtimeEvent(app, rooms = [], eventName, data) {
  const socketServer = app?.get('io');
  const uniqueRooms = uniqueObjectIds(rooms);
  if (socketServer && uniqueRooms.length > 0) {
    socketServer.to(uniqueRooms).emit(eventName, data);
  }
}
