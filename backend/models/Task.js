import mongoose from 'mongoose';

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
      enum: ['Pending', 'In Progress', 'Completed'],
      default: 'Pending',
    },
    completed: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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
