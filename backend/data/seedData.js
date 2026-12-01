import Task from '../models/Task.js';
import User from '../models/User.js';

const DEFAULT_USERS = [
  {
    fullName: 'Priya Sharma',
    email: 'priya@pulseworks.ai',
    password: 'Password123!',
    role: 'admin',
  },
  {
    fullName: 'Alex Rivera',
    email: 'alex@pulseworks.ai',
    password: 'Password123!',
    role: 'member',
  },
  {
    fullName: 'Maya Chen',
    email: 'maya@pulseworks.ai',
    password: 'Password123!',
    role: 'member',
  },
  {
    fullName: 'Jordan Lee',
    email: 'jordan@pulseworks.ai',
    password: 'Password123!',
    role: 'member',
  },
  {
    fullName: 'Rahul Nair',
    email: 'rahul@pulseworks.ai',
    password: 'Password123!',
    role: 'member',
  },
];

const DEFAULT_TASKS = [
  {
    title: 'Connect MongoDB persistence layer',
    description: 'Wire Mongoose models and Express endpoints for PulseWorks-AI tasks and users.',
    assignedEmployee: 'Priya Sharma',
    priority: 'High',
    dueDate: '2026-12-05',
    status: 'Completed',
    completed: true,
  },
  {
    title: 'Configure CI lint and build checks',
    description: 'Run ESLint and Vite build validation automatically on every pull request.',
    assignedEmployee: 'Maya Chen',
    priority: 'Medium',
    dueDate: '2026-12-08',
    status: 'In Progress',
    completed: false,
  },
  {
    title: 'Audit dashboard API error handling',
    description: 'Ensure retry states and toast alerts display cleanly when requests fail.',
    assignedEmployee: 'Alex Rivera',
    priority: 'Low',
    dueDate: '2026-12-12',
    status: 'Pending',
    completed: false,
  },
];

export async function seedDatabase({ reset = false } = {}) {
  if (reset) {
    await Promise.all([Task.deleteMany({}), User.deleteMany({})]);
  } else {
    const [taskCount, userCount] = await Promise.all([
      Task.countDocuments(),
      User.countDocuments(),
    ]);
    if (taskCount > 0 || userCount > 0) {
      return { seeded: false };
    }
  }

  for (const user of DEFAULT_USERS) {
    await User.create(user);
  }
  await Task.insertMany(DEFAULT_TASKS);

  return {
    seeded: true,
    users: DEFAULT_USERS.length,
    tasks: DEFAULT_TASKS.length,
  };
}
