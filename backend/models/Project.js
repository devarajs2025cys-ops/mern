import mongoose from 'mongoose';

export const PROJECT_STATUSES = ['Planning', 'Active', 'On Hold', 'Completed'];

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      minlength: [2, 'Project name must be at least 2 characters'],
      maxlength: [120, 'Project name cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Project description cannot exceed 1000 characters'],
      default: '',
    },
    startDate: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: (val) => !val || !Number.isNaN(Date.parse(val)),
        message: 'Please provide a valid project start date',
      },
    },
    endDate: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator(val) {
          if (!val) return true;
          if (Number.isNaN(Date.parse(val))) return false;
          if (this.startDate && !Number.isNaN(Date.parse(this.startDate))) {
            return Date.parse(val) >= Date.parse(this.startDate);
          }
          return true;
        },
        message: 'End date must be valid and on or after the start date',
      },
    },
    status: {
      type: String,
      enum: {
        values: PROJECT_STATUSES,
        message: 'Project status must be Planning, Active, On Hold, or Completed',
      },
      default: 'Planning',
    },
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

const Project = mongoose.model('Project', projectSchema);
export default Project;
