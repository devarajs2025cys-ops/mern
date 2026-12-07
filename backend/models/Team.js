import mongoose from 'mongoose';

const teamSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Team name is required'],
      trim: true,
      minlength: [2, 'Team name must be at least 2 characters'],
      maxlength: [100, 'Team name cannot exceed 100 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Team description cannot exceed 500 characters'],
      default: '',
    },
    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

teamSchema.pre('save', function deduplicateMembers() {
  if (!Array.isArray(this.members)) return;
  const seen = new Set();
  const deduped = [];
  for (const id of this.members) {
    if (!id) continue;
    const key = String(id);
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(id);
    }
  }
  this.members = deduped;
});

const Team = mongoose.model('Team', teamSchema);
export default Team;
