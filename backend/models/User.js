import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export const USER_ROLES = ['Admin', 'Manager', 'Employee'];

const ROLE_ALIASES = new Map([
  ['admin', 'Admin'],
  ['manager', 'Manager'],
  ['employee', 'Employee'],
  ['member', 'Employee'],
]);

export function normalizeUserRole(role) {
  if (typeof role !== 'string') return role;
  const trimmed = role.trim();
  return ROLE_ALIASES.get(trimmed.toLowerCase()) || trimmed;
}

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [80, 'Full name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: 'Role must be Admin, Manager, or Employee',
      },
      default: 'Employee',
      set: normalizeUserRole,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    lockUntil: {
      type: Date,
      select: false,
    },
    profileImage: {
      secure_url: { type: String, default: '' },
      public_id: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.matchPassword = function matchPassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

const User = mongoose.model('User', userSchema);
export default User;
