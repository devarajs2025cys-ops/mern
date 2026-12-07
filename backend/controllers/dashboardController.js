import Project from '../models/Project.js';
import Task, { TASK_STATUSES } from '../models/Task.js';
import Team from '../models/Team.js';
import User, { normalizeUserRole } from '../models/User.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getTodayDateString() {
  return new Date().toISOString().slice(0, 10);
}

export async function getDashboardSummary(req, res, next) {
  try {
    const role = normalizeUserRole(req.user?.role);
    const today = getTodayDateString();

    let teamFilter = {};
    let projectFilter = {};
    let taskFilter = {};

    if (role === 'Manager') {
      teamFilter = {
        $or: [
          { createdBy: req.user._id },
          { lead: req.user._id },
          { members: req.user._id },
        ],
      };
      projectFilter = {
        $or: [
          { createdBy: req.user._id },
          { managerId: req.user._id },
          { members: req.user._id },
        ],
      };
      const nameRegex = req.user.fullName
        ? new RegExp(`^${escapeRegex(req.user.fullName.trim())}$`, 'i')
        : null;
      taskFilter = {
        $or: [
          { assignedTo: req.user._id },
          ...(nameRegex ? [{ assignedTo: null, assignedEmployee: nameRegex }] : []),
          { createdBy: req.user._id },
          { managerId: req.user._id },
        ],
      };
    } else if (role !== 'Admin') {
      teamFilter = {
        $or: [{ members: req.user._id }, { lead: req.user._id }],
      };
      const memberTeams = await Team.find(teamFilter).select('_id').lean();
      const memberTeamIds = memberTeams.map((t) => t._id);
      projectFilter = {
        $or: [
          { members: req.user._id },
          ...(memberTeamIds.length > 0 ? [{ team: { $in: memberTeamIds } }] : []),
        ],
      };
      const nameRegex = req.user.fullName
        ? new RegExp(`^${escapeRegex(req.user.fullName.trim())}$`, 'i')
        : null;
      taskFilter = {
        $or: [
          { assignedTo: req.user._id },
          ...(nameRegex ? [{ assignedTo: null, assignedEmployee: nameRegex }] : []),
        ],
      };
    }

    const [
      totalUsers,
      activeUsers,
      totalTeams,
      projects,
      tasks,
    ] = await Promise.all([
      role === 'Admin'
        ? User.countDocuments()
        : role === 'Manager'
          ? User.countDocuments({ role: { $in: ['Employee', 'employee', 'member'] } })
          : Promise.resolve(null),
      role === 'Admin'
        ? User.countDocuments({ isActive: { $ne: false } })
        : role === 'Manager'
          ? User.countDocuments({
              role: { $in: ['Employee', 'employee', 'member'] },
              isActive: { $ne: false },
            })
          : Promise.resolve(null),
      Team.countDocuments(teamFilter),
      Project.find(projectFilter)
        .select('name status startDate endDate')
        .sort({ createdAt: -1 })
        .lean(),
      Task.find(taskFilter)
        .select('status completed dueDate assignedTo assignedEmployee project')
        .lean(),
    ]);

    const projectIds = projects.map((p) => p._id);
    const allProjectTasks =
      projectIds.length > 0
        ? await Task.find({ project: { $in: projectIds } })
            .select('project status completed')
            .lean()
        : [];

    const tasksByProject = new Map();
    for (const pt of allProjectTasks) {
      const key = String(pt.project);
      const entry = tasksByProject.get(key) || { total: 0, completed: 0 };
      entry.total += 1;
      if (pt.completed || pt.status === 'Completed') entry.completed += 1;
      tasksByProject.set(key, entry);
    }

    const projectsProgress = projects.map((proj) => {
      const counts = tasksByProject.get(String(proj._id)) || { total: 0, completed: 0 };
      const progressPercent =
        counts.total > 0
          ? Math.round((counts.completed / counts.total) * 100)
          : proj.status === 'Completed'
            ? 100
            : 0;
      return {
        id: String(proj._id),
        name: proj.name,
        status: proj.status,
        startDate: proj.startDate || '',
        endDate: proj.endDate || '',
        totalTasks: counts.total,
        completedTasks: counts.completed,
        progressPercent,
      };
    });

    const activeProjects = projects.filter((p) => p.status === 'Active').length;
    const completedProjects = projects.filter((p) => p.status === 'Completed').length;
    const planningProjects = projects.filter((p) => p.status === 'Planning').length;
    const onHoldProjects = projects.filter((p) => p.status === 'On Hold').length;

    const byStatus = {};
    for (const status of TASK_STATUSES) {
      byStatus[status] = 0;
    }

    let completedTasks = 0;
    let assignedTasks = 0;
    let overdueTasks = 0;

    for (const t of tasks) {
      if (t.status && byStatus[t.status] !== undefined) {
        byStatus[t.status] += 1;
      }
      if (t.completed || t.status === 'Completed') {
        completedTasks += 1;
      } else if (t.dueDate && t.dueDate < today) {
        overdueTasks += 1;
      }
      if (t.assignedTo || t.assignedEmployee) {
        assignedTasks += 1;
      }
    }

    return res.status(200).json({
      role,
      userStats:
        totalUsers !== null
          ? {
              totalUsers,
              activeUsers,
              inactiveUsers: Math.max(0, totalUsers - activeUsers),
            }
          : null,
      teamStats: {
        totalTeams,
      },
      projectStats: {
        totalProjects: projects.length,
        activeProjects,
        completedProjects,
        planningProjects,
        onHoldProjects,
        projectsProgress,
      },
      taskStats: {
        totalTasks: tasks.length,
        assignedTasks,
        completedTasks,
        overdueTasks,
        byStatus,
      },
    });
  } catch (err) {
    return next(err);
  }
}
