import { z } from 'zod';

export const EMPLOYEES = [
  'Priya Sharma',
  'Alex Rivera',
  'Maya Chen',
  'Jordan Lee',
  'Rahul Nair',
];

export const TASK_STATUSES = [
  'Not Started',
  'Started',
  'Pending',
  'Processing',
  'In Progress',
  'Completed',
];

export const TASK_PROGRESS_OPTIONS = [
  'Not Started',
  'Started',
  'Pending',
  'Processing',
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
});
