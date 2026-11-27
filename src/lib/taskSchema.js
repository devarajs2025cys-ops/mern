import { z } from 'zod';

export const EMPLOYEES = [
  'Priya Sharma',
  'Alex Rivera',
  'Maya Chen',
  'Jordan Lee',
  'Rahul Nair',
];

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
  status: z.enum(['Pending', 'In Progress', 'Completed'], {
    error: 'Please select Pending, In Progress, or Completed status',
  }),
});
