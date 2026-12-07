import mongoose from 'mongoose';

export const ACTIVITY_CATEGORIES = [
  'Admin',
  'Team',
  'Project',
  'Task',
  'Comment',
];

export const ACTIVITY_TYPES = [
  'admin.user_created',
  'admin.user_updated',
  'admin.user_activated',
  'admin.user_deactivated',
  'team.created',
  'team.updated',
  'team.member_added',
  'team.member_removed',
  'team.deleted',
  'project.created',
  'project.updated',
  'project.status_changed',
  'project.deleted',
  'task.created',
  'task.assigned',
  'task.status_changed',
  'task.priority_changed',
  'task.due_date_changed',
  'task.updated',
  'task.deleted',
  'task.comment_added',
];

const activitySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ACTIVITY_TYPES,
      required: [true, 'Activity type is required'],
      trim: true,
    },
    category: {
      type: String,
      enum: ACTIVITY_CATEGORIES,
      required: [true, 'Activity category is required'],
    },
    message: {
      type: String,
      required: [true, 'Activity message is required'],
      trim: true,
      maxlength: [500, 'Activity message cannot exceed 500 characters'],
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Performed-by user is required'],
    },
    performedByName: {
      type: String,
      trim: true,
      default: '',
    },
    targetUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    targetUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    targetTeam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    targetTeamName: {
      type: String,
      trim: true,
      default: '',
    },
    targetProject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
    },
    targetTask: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
    readBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

activitySchema.index({ timestamp: -1 });
activitySchema.index({ targetUsers: 1, timestamp: -1 });
activitySchema.index({ targetTeam: 1, timestamp: -1 });

const Activity = mongoose.model('Activity', activitySchema);
export default Activity;
