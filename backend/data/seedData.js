import Task from '../models/Task.js';
import User from '../models/User.js';

const DEFAULT_USERS = [
  {
    fullName: 'Priya Sharma',
    email: 'priya@pulseworks.ai',
    password: 'Password123!',
    role: 'Admin',
  },
  {
    fullName: 'Alex Rivera',
    email: 'alex@pulseworks.ai',
    password: 'Password123!',
    role: 'Manager',
  },
  {
    fullName: 'Maya Chen',
    email: 'maya@pulseworks.ai',
    password: 'Password123!',
    role: 'Employee',
  },
  {
    fullName: 'Jordan Lee',
    email: 'jordan@pulseworks.ai',
    password: 'Password123!',
    role: 'Employee',
  },
  {
    fullName: 'Rahul Nair',
    email: 'rahul@pulseworks.ai',
    password: 'Password123!',
    role: 'Employee',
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
    createdByEmail: 'priya@pulseworks.ai',
    managerEmail: null,
    assignedEmail: 'priya@pulseworks.ai',
  },
  {
    title: 'Configure CI lint and build checks',
    description: 'Run ESLint and Vite build validation automatically on every pull request.',
    assignedEmployee: 'Maya Chen',
    priority: 'Medium',
    dueDate: '2026-12-08',
    status: 'In Progress',
    completed: false,
    createdByEmail: 'alex@pulseworks.ai',
    managerEmail: 'alex@pulseworks.ai',
    assignedEmail: 'maya@pulseworks.ai',
  },
  {
    title: 'Audit dashboard API error handling',
    description: 'Ensure retry states and toast alerts display cleanly when requests fail.',
    assignedEmployee: 'Alex Rivera',
    priority: 'Low',
    dueDate: '2026-12-12',
    status: 'Pending',
    completed: false,
    createdByEmail: 'priya@pulseworks.ai',
    managerEmail: 'alex@pulseworks.ai',
    assignedEmail: 'alex@pulseworks.ai',
  },
];

async function migrateLegacyRoles() {
  await Promise.all([
    User.collection.updateMany({ role: 'admin' }, { $set: { role: 'Admin' } }),
    User.collection.updateMany({ role: 'manager' }, { $set: { role: 'Manager' } }),
    User.collection.updateMany(
      { role: { $in: ['member', 'employee'] } },
      { $set: { role: 'Employee' } }
    ),
  ]);
}

export async function seedDatabase({ reset = false } = {}) {
  if (reset) {
    await Promise.all([Task.deleteMany({}), User.deleteMany({})]);
  } else {
    await migrateLegacyRoles();
    const [taskCount, userCount] = await Promise.all([
      Task.countDocuments(),
      User.countDocuments(),
    ]);
    if (taskCount > 0 || userCount > 0) {
      return { seeded: false };
    }
  }

  const usersByEmail = new Map();
  for (const userData of DEFAULT_USERS) {
    const created = await User.create(userData);
    usersByEmail.set(created.email, created);
  }

  const tasksToInsert = DEFAULT_TASKS.map(
    ({ createdByEmail, managerEmail, assignedEmail, ...taskFields }) => ({
      ...taskFields,
      createdBy: usersByEmail.get(createdByEmail)?._id || null,
      managerId: managerEmail ? usersByEmail.get(managerEmail)?._id || null : null,
      assignedTo: usersByEmail.get(assignedEmail)?._id || null,
    })
  );

  await Task.insertMany(tasksToInsert);

  return {
    seeded: true,
    users: DEFAULT_USERS.length,
    tasks: tasksToInsert.length,
  };
}
