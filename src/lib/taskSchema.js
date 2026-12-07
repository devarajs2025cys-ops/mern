import { z } from 'zod';

export const EMPLOYEES = [
  'Priya Sharma',
  'Alex Rivera',
  'Maya Chen',
  'Jordan Lee',
  'Rahul Nair',
];

export const USER_ROLES = ['Admin', 'Manager', 'Employee'];

export const PROJECT_STATUSES = ['Planning', 'Active', 'On Hold', 'Completed'];

export const PROJECT_STATUS_VARIANTS = {
  Planning: 'outline',
  Active: 'success',
  'On Hold': 'warning',
  Completed: 'secondary',
};

export const TASK_STATUSES = [
  'Not Started',
  'Started',
  'Pending',
  'Processing',
  'In Progress',
  'In Review',
  'Completed',
];

export const TASK_PROGRESS_OPTIONS = [
  'Not Started',
  'Started',
  'Pending',
  'Processing',
  'In Progress',
  'In Review',
  'Completed',
];

export const PRIORITY_VARIANTS = {
  Low: 'secondary',
  Medium: 'warning',
  High: 'destructive',
};

export const STATUS_VARIANTS = {
  'Not Started': 'outline',
  Started: 'secondary',
  Pending: 'warning',
  Processing: 'neutral',
  'In Progress': 'neutral',
  'In Review': 'warning',
  Completed: 'success',
};

export function getTaskProgressOptions(currentStatus) {
  if (currentStatus && !TASK_PROGRESS_OPTIONS.includes(currentStatus)) {
    return [...TASK_PROGRESS_OPTIONS.slice(0, -1), currentStatus, 'Completed'];
  }
  return TASK_PROGRESS_OPTIONS;
}

export const taskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Task Title is required and must be at least 3 characters'),
  description: z
    .string()
    .trim()
    .min(1, 'Description is required'),
  assignedEmployee: z
    .string()
    .min(1, 'Please select an assigned employee'),
  priority: z.enum(['Low', 'Medium', 'High'], {
    error: 'Please select Low, Medium, or High priority',
  }),
  dueDate: z
    .string()
    .min(1, 'Please select a valid due date')
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: 'Please enter a valid due date',
    }),
  status: z.enum(TASK_STATUSES, {
    error: 'Please select a valid task progress status',
  }),
  team: z.string().optional().default(''),
  project: z.string().optional().default(''),
});

export const userCreateSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(80, 'Full name cannot exceed 80 characters'),
  email: z.string().trim().email('Please enter a valid email address'),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters'),
  role: z.enum(USER_ROLES, {
    error: 'Please select Admin, Manager, or Employee',
  }),
  isActive: z.boolean().default(true),
});

export const userUpdateSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(80, 'Full name cannot exceed 80 characters'),
  email: z.string().trim().email('Please enter a valid email address'),
  password: z
    .string()
    .optional()
    .default('')
    .refine((val) => !val || val.length >= 6, {
      message: 'Password must be at least 6 characters if provided',
    }),
  role: z.enum(USER_ROLES, {
    error: 'Please select Admin, Manager, or Employee',
  }),
  isActive: z.boolean().default(true),
});

export const teamFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Team name must be at least 2 characters')
    .max(100, 'Team name cannot exceed 100 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Team description cannot exceed 500 characters')
    .optional()
    .default(''),
  lead: z.string().optional().default(''),
});

export const projectFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Project name must be at least 2 characters')
      .max(120, 'Project name cannot exceed 120 characters'),
    description: z
      .string()
      .trim()
      .max(1000, 'Project description cannot exceed 1000 characters')
      .optional()
      .default(''),
    startDate: z
      .string()
      .optional()
      .default('')
      .refine((val) => !val || !Number.isNaN(Date.parse(val)), {
        message: 'Please enter a valid start date',
      }),
    endDate: z
      .string()
      .optional()
      .default('')
      .refine((val) => !val || !Number.isNaN(Date.parse(val)), {
        message: 'Please enter a valid end date',
      }),
    status: z.enum(PROJECT_STATUSES, {
      error: 'Please select a valid project status',
    }),
    team: z.string().optional().default(''),
    managerId: z.string().optional().default(''),
  })
  .refine(
    (data) =>
      !data.startDate ||
      !data.endDate ||
      Date.parse(data.endDate) >= Date.parse(data.startDate),
    {
      message: 'End date must be on or after the start date',
      path: ['endDate'],
    }
  );
