import mongoose from 'mongoose';

export const TASK_STATUSES = [
  'Not Started',
  'Started',
  'Pending',
  'In Progress',
  'Processing',
  'In Review',
  'Completed',
];

const commentSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: [true, 'Comment text is required'],
      trim: true,
      maxlength: [1000, 'Comment cannot exceed 1000 characters'],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    authorName: {
      type: String,
      trim: true,
      default: '',
    },
    authorRole: {
      type: String,
      trim: true,
      default: 'Employee',
    },
  },
  { timestamps: true }
);

const reportFileSchema = new mongoose.Schema(
  {
    originalName: { type: String, required: true },
    filename: { type: String },
    publicId: { type: String },
    resourceType: { type: String, enum: ['image', 'raw'] },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    url: { type: String, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Task Title is required'],
      trim: true,
      minlength: [3, 'Task Title must be at least 3 characters'],
      maxlength: [160, 'Task Title cannot exceed 160 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    assignedEmployee: {
      type: String,
      required: [true, 'Assigned Employee is required'],
      trim: true,
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      required: [true, 'Priority is required'],
    },
    dueDate: {
      type: String,
      required: [true, 'Due Date is required'],
      validate: {
        validator: (val) => Boolean(val) && !Number.isNaN(Date.parse(val)),
        message: 'Please provide a valid due date',
      },
    },
    status: {
      type: String,
      enum: TASK_STATUSES,
      default: 'Not Started',
    },
    completed: {
      type: Boolean,
      default: false,
    },
    reportFile: {
      type: reportFileSchema,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
    },
    comments: {
      type: [commentSchema],
      default: [],
    },
  },
  { timestamps: true }
);

taskSchema.pre('save', function syncCompleted() {
  if (this.isModified('status')) {
    this.completed = this.status === 'Completed';
  } else if (this.isModified('completed')) {
    this.status = this.completed ? 'Completed' : 'Pending';
  }
});

const Task = mongoose.model('Task', taskSchema);
export default Task;
