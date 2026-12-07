import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  FileText,
  FolderKanban,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import ActivityFeed from '@/components/ActivityFeed';
import CreateTaskForm from '@/components/CreateTaskForm';
import TaskDetailsModal from '@/components/TaskDetailsModal';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { useSocket } from '@/hooks/useSocket';
import {
  createUser,
  deleteTask,
  extractApiError,
  fetchDashboardSummary,
  fetchEmployees,
  fetchProjects,
  fetchTasks,
  fetchTeams,
  fetchUsers,
  toggleTaskStatus,
  updateTaskProgress,
  updateUserStatus,
} from '@/lib/api';
import {
  EMPLOYEES,
  PROJECT_STATUS_VARIANTS,
  STATUS_VARIANTS,
  TASK_STATUSES,
  getTaskProgressOptions,
} from '@/lib/taskSchema';
import { cn } from '@/lib/utils';

async function fetchDashboardPayload(role) {
  const [summaryData, tasksData, directoryData, teamsData, projectsData] =
    await Promise.all([
      fetchDashboardSummary().catch(() => null),
      fetchTasks(),
      role === 'Admin'
        ? fetchUsers()
        : role === 'Manager'
          ? fetchEmployees()
          : Promise.resolve([]),
      fetchTeams().catch(() => []),
      fetchProjects().catch(() => []),
    ]);
  return {
    summary: summaryData,
    tasks: Array.isArray(tasksData) ? tasksData : [],
    users: Array.isArray(directoryData) ? directoryData : [],
    teams: Array.isArray(teamsData) ? teamsData : [],
    projects: Array.isArray(projectsData) ? projectsData : [],
  };
}

export default function DashboardPage() {
  const { user, loading: authLoading, isAuthenticated } = useAuth();
  const { subscribe } = useSocket();
  const [dataState, setDataState] = useState({
    ownerKey: '',
    summary: null,
    tasks: [],
    users: [],
    teams: [],
    projects: [],
    error: '',
  });
  const [busyId, setBusyId] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [detailsTask, setDetailsTask] = useState(null);
  const [showAddUser, setShowAddUser] = useState(false);
  const [newUserDraft, setNewUserDraft] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'Employee',
  });
  const [userActionBusy, setUserActionBusy] = useState('');

  const role = user?.role || 'Employee';
  const activeOwnerKey = user?.id ? `${user.id}:${role}` : '';
  const isAdmin = role === 'Admin';
  const isManager = role === 'Manager';
  const canCreateOrEdit = isAdmin || isManager;

  const isSynced = Boolean(activeOwnerKey) && dataState.ownerKey === activeOwnerKey;
  const summary = isSynced ? dataState.summary : null;
  const tasks = isSynced ? dataState.tasks : [];
  const users = isSynced ? dataState.users : [];
  const teams = isSynced ? dataState.teams : [];
  const projects = isSynced ? dataState.projects : [];
  const error = isSynced ? dataState.error : '';
  const loading = Boolean(authLoading || (isAuthenticated && !isSynced));

  const refreshSummaryOnly = useCallback(async () => {
    if (!isAuthenticated || !activeOwnerKey) return;
    try {
      const summaryData = await fetchDashboardSummary();
      setDataState((prev) =>
        prev.ownerKey === activeOwnerKey ? { ...prev, summary: summaryData } : prev
      );
    } catch {
      // Keep existing metrics if silent summary refresh fails
    }
  }, [activeOwnerKey, isAuthenticated]);

  const loadDashboardData = useCallback(async () => {
    if (!isAuthenticated || !activeOwnerKey) return;
    try {
      const data = await fetchDashboardPayload(role);
      setDataState({
        ownerKey: activeOwnerKey,
        summary: data.summary,
        tasks: data.tasks,
        users: data.users,
        teams: data.teams,
        projects: data.projects,
        error: '',
      });
    } catch (err) {
      setDataState((prev) => ({
        ownerKey: activeOwnerKey,
        summary: prev.ownerKey === activeOwnerKey ? prev.summary : null,
        tasks: prev.ownerKey === activeOwnerKey ? prev.tasks : [],
        users: prev.ownerKey === activeOwnerKey ? prev.users : [],
        teams: prev.ownerKey === activeOwnerKey ? prev.teams : [],
        projects: prev.ownerKey === activeOwnerKey ? prev.projects : [],
        error: extractApiError(err, 'Failed to fetch dashboard data from MongoDB API.'),
      }));
    }
  }, [activeOwnerKey, isAuthenticated, role]);

  useEffect(() => {
    if (authLoading || !isAuthenticated || !activeOwnerKey) return;

    let active = true;
    fetchDashboardPayload(role)
      .then((data) => {
        if (!active) return;
        setDataState({
          ownerKey: activeOwnerKey,
          summary: data.summary,
          tasks: data.tasks,
          users: data.users,
          teams: data.teams,
          projects: data.projects,
          error: '',
        });
      })
      .catch((err) => {
        if (!active) return;
        setDataState({
          ownerKey: activeOwnerKey,
          summary: null,
          tasks: [],
          users: [],
          teams: [],
          projects: [],
          error: extractApiError(err, 'Failed to fetch dashboard data from MongoDB API.'),
        });
      });
    return () => {
      active = false;
    };
  }, [activeOwnerKey, authLoading, isAuthenticated, role]);

  useEffect(() => {
    if (!activeOwnerKey) return undefined;

    const handleTaskCreated = (incoming) => {
      if (!incoming?.id) return;
      setDataState((prev) => {
        if (prev.ownerKey !== activeOwnerKey) return prev;
        if (prev.tasks.some((t) => (t.id || t._id) === incoming.id)) return prev;
        return { ...prev, tasks: [incoming, ...prev.tasks] };
      });
      void refreshSummaryOnly();
    };

    const handleTaskUpdated = (incoming) => {
      const incomingId = incoming?.id || incoming?._id;
      if (!incomingId) return;
      setDataState((prev) => {
        if (prev.ownerKey !== activeOwnerKey) return prev;
        const exists = prev.tasks.some((t) => (t.id || t._id) === incomingId);
        return {
          ...prev,
          tasks: exists
            ? prev.tasks.map((t) => ((t.id || t._id) === incomingId ? incoming : t))
            : [incoming, ...prev.tasks],
        };
      });
      setDetailsTask((prev) =>
        prev && (prev.id || prev._id) === incomingId ? incoming : prev
      );
      void refreshSummaryOnly();
    };

    const handleTaskDeleted = (payload) => {
      const deletedId = payload?.id;
      if (!deletedId) return;
      setDataState((prev) => {
        if (prev.ownerKey !== activeOwnerKey) return prev;
        return {
          ...prev,
          tasks: prev.tasks.filter((t) => (t.id || t._id) !== deletedId),
        };
      });
      setDetailsTask((prev) =>
        prev && (prev.id || prev._id) === deletedId ? null : prev
      );
      void refreshSummaryOnly();
    };

    const handleUserUpsert = (incoming) => {
      void refreshSummaryOnly();
      if (!incoming?.id || role !== 'Admin') return;
      setDataState((prev) => {
        if (prev.ownerKey !== activeOwnerKey) return prev;
        const exists = prev.users.some((u) => u.id === incoming.id);
        return {
          ...prev,
          users: exists
            ? prev.users.map((u) => (u.id === incoming.id ? incoming : u))
            : [...prev.users, incoming],
        };
      });
    };

    const unsubs = [
      subscribe('task:created', handleTaskCreated),
      subscribe('task:updated', handleTaskUpdated),
      subscribe('task:deleted', handleTaskDeleted),
      subscribe('user:created', handleUserUpsert),
      subscribe('user:updated', handleUserUpsert),
      subscribe('user:status_changed', handleUserUpsert),
      subscribe('user:deleted', () => void refreshSummaryOnly()),
      subscribe('team:created', () => void refreshSummaryOnly()),
      subscribe('team:updated', () => void refreshSummaryOnly()),
      subscribe('team:deleted', () => void refreshSummaryOnly()),
      subscribe('project:created', () => void refreshSummaryOnly()),
      subscribe('project:updated', () => void refreshSummaryOnly()),
      subscribe('project:deleted', () => void refreshSummaryOnly()),
    ];
    return () => unsubs.forEach((off) => off());
  }, [activeOwnerKey, role, subscribe, refreshSummaryOnly]);

  const updateTasksList = (updater) => {
    setDataState((prev) => {
      if (prev.ownerKey !== activeOwnerKey) return prev;
      return { ...prev, error: '', tasks: updater(prev.tasks) };
    });
  };

  const setDashboardError = (message) => {
    setDataState((prev) => ({
      ...prev,
      ownerKey: activeOwnerKey,
      error: message,
    }));
  };

  const handleToggleTask = async (task) => {
    const taskId = task.id || task._id;
    setBusyId(taskId);
    try {
      const updated = await toggleTaskStatus(taskId, !task.completed);
      updateTasksList((prev) =>
        prev.map((item) => ((item.id || item._id) === taskId ? updated : item))
      );
      setDetailsTask((prev) =>
        prev && (prev.id || prev._id) === taskId ? updated : prev
      );
      void refreshSummaryOnly();
    } catch (err) {
      setDashboardError(extractApiError(err, 'Could not update task status.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleProgressChange = async (task, nextStatus) => {
    const taskId = task.id || task._id;
    if (!taskId || nextStatus === task.status) return;
    setBusyId(taskId);
    try {
      const updated = await updateTaskProgress(taskId, nextStatus);
      updateTasksList((prev) =>
        prev.map((item) => ((item.id || item._id) === taskId ? updated : item))
      );
      setDetailsTask((prev) =>
        prev && (prev.id || prev._id) === taskId ? updated : prev
      );
      void refreshSummaryOnly();
    } catch (err) {
      setDashboardError(extractApiError(err, 'Could not update task progress.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTask = async (taskId) => {
    setBusyId(taskId);
    try {
      await deleteTask(taskId);
      updateTasksList((prev) => prev.filter((item) => (item.id || item._id) !== taskId));
      setDetailsTask((prev) =>
        prev && (prev.id || prev._id) === taskId ? null : prev
      );
      setEditingTask((prev) =>
        prev && (prev.id || prev._id) === taskId ? null : prev
      );
      void refreshSummaryOnly();
    } catch (err) {
      setDashboardError(extractApiError(err, 'Could not delete task.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleTaskUpdated = (updatedTask) => {
    const updatedId = updatedTask.id || updatedTask._id;
    updateTasksList((prev) =>
      prev.map((item) => ((item.id || item._id) === updatedId ? updatedTask : item))
    );
    setDetailsTask((prev) =>
      prev && (prev.id || prev._id) === updatedId ? updatedTask : prev
    );
    setEditingTask(null);
    void refreshSummaryOnly();
  };

  const handleReportUpdated = (updatedTask) => {
    const updatedId = updatedTask.id || updatedTask._id;
    updateTasksList((prev) =>
      prev.map((item) => ((item.id || item._id) === updatedId ? updatedTask : item))
    );
    setDetailsTask((prev) =>
      prev && (prev.id || prev._id) === updatedId ? updatedTask : prev
    );
    setEditingTask((prev) =>
      prev && (prev.id || prev._id) === updatedId ? updatedTask : prev
    );
  };

  const handleCreateUserSubmit = async (event) => {
    event.preventDefault();
    if (userActionBusy) return;
    setUserActionBusy('create');
    try {
      const created = await createUser(newUserDraft);
      setNewUserDraft({
        fullName: '',
        email: '',
        password: '',
        role: 'Employee',
      });
      setShowAddUser(false);
      setDataState((prev) =>
        prev.ownerKey !== activeOwnerKey || prev.users.some((u) => u.id === created.id)
          ? prev
          : { ...prev, users: [...prev.users, created] }
      );
    } catch (err) {
      setDashboardError(extractApiError(err, 'Could not create user account.'));
    } finally {
      setUserActionBusy('');
    }
  };

  const handleToggleUserActive = async (member) => {
    if (!member?.id || userActionBusy) return;
    setUserActionBusy(member.id);
    try {
      const updated = await updateUserStatus(member.id, member.isActive === false);
      setDataState((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === updated.id ? updated : u)),
      }));
    } catch (err) {
      setDashboardError(extractApiError(err, 'Could not update user activation status.'));
    } finally {
      setUserActionBusy('');
    }
  };

  const employeeOptions =
    users.length > 0
      ? users.map((u) => u.fullName)
      : EMPLOYEES;

  const today = new Date().toISOString().slice(0, 10);
  const completedCount = summary?.taskStats?.completedTasks ?? tasks.filter((t) => t.completed).length;
  const totalTasksCount = summary?.taskStats?.totalTasks ?? tasks.length;
  const assignedTasksCount =
    summary?.taskStats?.assignedTasks ??
    tasks.filter((t) => Boolean(t.assignedTo || t.assignedEmployee)).length;
  const overdueTasksCount =
    summary?.taskStats?.overdueTasks ??
    tasks.filter((t) => !t.completed && t.status !== 'Completed' && t.dueDate && t.dueDate < today).length;
  const activeUsersCount =
    summary?.userStats?.activeUsers ?? users.filter((u) => u.isActive !== false).length;
  const totalUsersCount = summary?.userStats?.totalUsers ?? users.length;
  const totalTeamsCount = summary?.teamStats?.totalTeams ?? teams.length;
  const totalProjectsCount = summary?.projectStats?.totalProjects ?? projects.length;
  const activeProjectsCount =
    summary?.projectStats?.activeProjects ??
    projects.filter((p) => p.status === 'Active').length;
  const completedProjectsCount =
    summary?.projectStats?.completedProjects ??
    projects.filter((p) => p.status === 'Completed').length;
  const projectsProgress = summary?.projectStats?.projectsProgress || [];
  const taskStatusCounts =
    summary?.taskStats?.byStatus ||
    TASK_STATUSES.reduce((acc, s) => {
      acc[s] = tasks.filter((t) => t.status === s).length;
      return acc;
    }, {});

  return (
    <main className="min-h-[calc(100svh-140px)] bg-zinc-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
                Dashboard
              </h1>
              {user?.role && <Badge variant="neutral">{role}</Badge>}
            </div>
            <p className="mt-1 text-sm text-zinc-600">
              {isAdmin
                ? 'Full Admin access to tasks, users, and real-time workspace updates.'
                : isManager
                  ? 'Manager view for assigned team tasks, employees, and live activity.'
                  : 'Employee view showing your assigned tasks and real-time updates.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={loadDashboardData}
              disabled={loading}
              className="h-9 gap-1.5 border-zinc-300 text-zinc-800"
            >
              <RefreshCw
                className={cn('size-3.5', loading && 'animate-spin')}
                aria-hidden="true"
              />
              Refresh
            </Button>
            {canCreateOrEdit && (
              <Link
                to="/tasks"
                className={cn(
                  buttonVariants({ size: 'default' }),
                  'h-9 gap-1.5 bg-zinc-900 text-white hover:bg-zinc-800'
                )}
              >
                <Plus className="size-3.5" aria-hidden="true" />
                New Task
              </Link>
            )}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadDashboardData}
              className="border-rose-300 bg-white text-rose-800 hover:bg-rose-100"
            >
              Retry
            </Button>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-zinc-200 bg-white py-4 shadow-xs">
            <CardHeader className="pb-1">
              <CardDescription className="text-xs font-medium text-zinc-500">
                {isAdmin ? 'Total & Active Users' : isManager ? 'Managed Employees' : 'Your Access Role'}
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-zinc-900">
                {loading
                  ? '—'
                  : summary?.userStats || canCreateOrEdit
                    ? `${activeUsersCount} / ${totalUsersCount}`
                    : role}
              </CardTitle>
              <p className="text-[11px] text-zinc-500">
                {loading
                  ? 'Loading...'
                  : summary?.userStats || canCreateOrEdit
                    ? `${activeUsersCount} active accounts`
                    : 'Authenticated via HttpOnly JWT'}
              </p>
            </CardHeader>
          </Card>

          <Card className="border-zinc-200 bg-white py-4 shadow-xs">
            <CardHeader className="pb-1">
              <CardDescription className="text-xs font-medium text-zinc-500">
                Teams &amp; Projects
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-zinc-900">
                {loading ? '—' : `${totalTeamsCount} / ${totalProjectsCount}`}
              </CardTitle>
              <p className="text-[11px] text-zinc-500">
                {loading
                  ? 'Loading...'
                  : `${activeProjectsCount} active • ${completedProjectsCount} completed projects`}
              </p>
            </CardHeader>
          </Card>

          <Card className="border-zinc-200 bg-white py-4 shadow-xs">
            <CardHeader className="pb-1">
              <CardDescription className="text-xs font-medium text-zinc-500">
                {isAdmin ? 'Workspace Tasks' : 'Assigned Tasks'}
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-zinc-900">
                {loading ? '—' : totalTasksCount}
              </CardTitle>
              <p className="text-[11px] text-zinc-500">
                {loading
                  ? 'Loading...'
                  : `${assignedTasksCount} assigned • ${completedCount} completed`}
              </p>
            </CardHeader>
          </Card>

          <Card className="border-zinc-200 bg-white py-4 shadow-xs">
            <CardHeader className="pb-1">
              <CardDescription className="flex items-center gap-1.5 text-xs font-medium text-zinc-500">
                <Clock className="size-3.5 text-zinc-400" aria-hidden="true" />
                Overdue Tasks
              </CardDescription>
              <CardTitle
                className={cn(
                  'text-2xl font-bold',
                  overdueTasksCount > 0 ? 'text-rose-600' : 'text-emerald-700'
                )}
              >
                {loading ? '—' : overdueTasksCount}
              </CardTitle>
              <p className="text-[11px] text-zinc-500">
                {overdueTasksCount > 0
                  ? 'Incomplete past due date'
                  : 'All active deadlines on track'}
              </p>
            </CardHeader>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="border-zinc-200 bg-white shadow-xs lg:col-span-5">
            <CardHeader className="border-b border-zinc-100 pb-3">
              <CardTitle className="text-sm font-semibold text-zinc-900">
                Task Status Summary
              </CardTitle>
              <CardDescription className="text-xs text-zinc-500">
                Live distribution across workflow stages
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2.5 pt-4 sm:grid-cols-3 lg:grid-cols-2">
              {TASK_STATUSES.map((statusName) => (
                <div
                  key={statusName}
                  className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-2 text-xs"
                >
                  <Badge variant={STATUS_VARIANTS[statusName] || 'outline'}>
                    {statusName}
                  </Badge>
                  <span className="font-semibold text-zinc-900">
                    {loading ? '—' : taskStatusCounts[statusName] || 0}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-zinc-200 bg-white shadow-xs lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                  <FolderKanban className="size-4 text-zinc-700" aria-hidden="true" />
                  Project Progress
                </CardTitle>
                <CardDescription className="text-xs text-zinc-500">
                  Completion tracked from assigned project tasks
                </CardDescription>
              </div>
              <Link
                to="/workspace"
                className="text-xs font-medium text-zinc-700 underline-offset-4 hover:underline"
              >
                Open Workspace
              </Link>
            </CardHeader>
            <CardContent className="pt-4">
              {loading ? (
                <div className="space-y-2.5">
                  {[1, 2].map((i) => (
                    <div key={i} className="h-10 animate-pulse rounded-lg bg-zinc-100" />
                  ))}
                </div>
              ) : projectsProgress.length === 0 ? (
                <p className="py-4 text-center text-xs text-zinc-500">
                  No projects assigned to your scope yet.
                </p>
              ) : (
                <ul className="space-y-3">
                  {projectsProgress.slice(0, 5).map((proj) => (
                    <li key={proj.id} className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-medium text-zinc-900">
                            {proj.name}
                          </span>
                          <Badge
                            variant={PROJECT_STATUS_VARIANTS[proj.status] || 'outline'}
                          >
                            {proj.status}
                          </Badge>
                        </div>
                        <span className="shrink-0 text-zinc-500">
                          {proj.completedTasks}/{proj.totalTasks} tasks ({proj.progressPercent}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all"
                          style={{ width: `${proj.progressPercent}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="border-zinc-200 bg-white shadow-xs lg:col-span-7">
            <CardHeader className="border-b border-zinc-100 pb-4">
              <CardTitle className="text-base font-semibold text-zinc-900">
                {isAdmin ? 'MongoDB Tasks' : 'Your Assigned Tasks'}
              </CardTitle>
              <CardDescription className="text-xs text-zinc-500">
                Update progress, upload reports, or post comments in real time
              </CardDescription>
            </CardHeader>

            <CardContent>
              {loading ? (
                <div className="space-y-3" aria-label="Loading tasks">
                  {[1, 2, 3].map((item) => (
                    <div
                      key={item}
                      className="h-12 animate-pulse rounded-lg bg-zinc-100"
                    />
                  ))}
                </div>
              ) : tasks.length === 0 ? (
                <p className="py-6 text-center text-sm text-zinc-500">
                  No tasks assigned to your account yet.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {tasks.map((task) => {
                    const taskId = task.id || task._id;
                    return (
                      <li
                        key={taskId}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <button
                          type="button"
                          disabled={busyId === taskId}
                          onClick={() => handleToggleTask(task)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:opacity-60"
                        >
                          {task.completed ? (
                            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                          ) : (
                            <Circle className="size-4 shrink-0 text-zinc-400" />
                          )}
                          <div className="min-w-0">
                            <p
                              className={cn(
                                'truncate text-sm',
                                task.completed
                                  ? 'text-zinc-400 line-through'
                                  : 'font-medium text-zinc-900'
                              )}
                            >
                              {task.title}
                            </p>
                            <p className="text-xs text-zinc-500">
                              {task.assignedEmployee} &bull; Due {task.dueDate}
                            </p>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          {task.reportFile ? (
                            <a
                              href={task.reportFile.url}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`View report for ${task.title}`}
                              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100"
                            >
                              <FileText className="size-3 text-emerald-600" aria-hidden="true" />
                              Report
                            </a>
                          ) : task.completed ? (
                            <button
                              type="button"
                              onClick={() => setDetailsTask(task)}
                              aria-label={`Upload report for ${task.title}`}
                              className="inline-flex items-center gap-1 rounded-md border border-dashed border-zinc-300 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700 hover:border-zinc-500 hover:bg-zinc-50"
                            >
                              <FileText className="size-3 text-zinc-500" aria-hidden="true" />
                              Upload Report
                            </button>
                          ) : null}
                          <select
                            aria-label={`Progress for ${task.title}`}
                            value={task.status}
                            disabled={busyId === taskId}
                            onChange={(e) => handleProgressChange(task, e.target.value)}
                            className="h-7 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs font-medium text-zinc-800 outline-none focus-visible:border-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900/15 disabled:opacity-50"
                          >
                            {getTaskProgressOptions(task.status).map((statusOption) => (
                              <option key={statusOption} value={statusOption}>
                                {statusOption}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setDetailsTask(task)}
                            aria-label={`Details for ${task.title}`}
                            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
                          >
                            <Eye className="size-3.5" />
                          </button>
                          {canCreateOrEdit && (
                            <button
                              type="button"
                              onClick={() => setEditingTask(task)}
                              aria-label={`Edit ${task.title}`}
                              className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={busyId === taskId}
                              onClick={() => handleDeleteTask(taskId)}
                              aria-label={`Delete ${task.title}`}
                              className="rounded-md p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="border-zinc-200 bg-white shadow-xs lg:col-span-5">
            <CardHeader className="border-b border-zinc-100 pb-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-900">
                    {canCreateOrEdit ? (
                      <Users className="size-4 text-zinc-700" aria-hidden="true" />
                    ) : (
                      <ShieldCheck className="size-4 text-zinc-700" aria-hidden="true" />
                    )}
                    {isAdmin
                      ? 'All Users'
                      : isManager
                        ? 'Employees'
                        : 'Your Permissions'}
                  </CardTitle>
                  <CardDescription className="text-xs text-zinc-500">
                    {isAdmin
                      ? 'Create, activate, or deactivate workspace accounts'
                      : isManager
                        ? 'Employee accounts available for task assignment'
                        : 'Authenticated via HttpOnly JWT cookie'}
                  </CardDescription>
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-1.5">
                    <Link
                      to="/users"
                      className="text-xs font-medium text-zinc-600 underline-offset-4 hover:text-zinc-900 hover:underline"
                    >
                      Manage
                    </Link>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setShowAddUser((prev) => !prev)}
                      className="h-8 gap-1 border-zinc-300 px-2.5 text-xs text-zinc-800"
                    >
                      <UserPlus className="size-3.5" aria-hidden="true" />
                      {showAddUser ? 'Close' : 'Add User'}
                    </Button>
                  </div>
                )}
              </div>

              {isAdmin && showAddUser && (
                <form
                  onSubmit={handleCreateUserSubmit}
                  className="mt-3 space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3"
                >
                  <Input
                    type="text"
                    placeholder="Full name"
                    required
                    value={newUserDraft.fullName}
                    onChange={(e) =>
                      setNewUserDraft((prev) => ({ ...prev, fullName: e.target.value }))
                    }
                    className="h-8 border-zinc-300 bg-white text-xs"
                  />
                  <Input
                    type="email"
                    placeholder="Email address"
                    required
                    value={newUserDraft.email}
                    onChange={(e) =>
                      setNewUserDraft((prev) => ({ ...prev, email: e.target.value }))
                    }
                    className="h-8 border-zinc-300 bg-white text-xs"
                  />
                  <div className="flex gap-2">
                    <Input
                      type="password"
                      placeholder="Password (min 6)"
                      minLength={6}
                      required
                      value={newUserDraft.password}
                      onChange={(e) =>
                        setNewUserDraft((prev) => ({ ...prev, password: e.target.value }))
                      }
                      className="h-8 flex-1 border-zinc-300 bg-white text-xs"
                    />
                    <select
                      aria-label="New user role"
                      value={newUserDraft.role}
                      onChange={(e) =>
                        setNewUserDraft((prev) => ({ ...prev, role: e.target.value }))
                      }
                      className="h-8 rounded-md border border-zinc-300 bg-white px-2 text-xs text-zinc-800"
                    >
                      <option value="Employee">Employee</option>
                      <option value="Manager">Manager</option>
                      <option value="Admin">Admin</option>
                    </select>
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={userActionBusy === 'create'}
                    className="h-8 w-full bg-zinc-900 text-xs text-white hover:bg-zinc-800"
                  >
                    {userActionBusy === 'create' ? 'Creating...' : 'Create User'}
                  </Button>
                </form>
              )}
            </CardHeader>

            <CardContent>
              {!canCreateOrEdit ? (
                <ul className="space-y-2.5 text-xs text-zinc-600">
                  <li className="rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2">
                    Receive real-time task, team, project, and comment alerts via Socket.IO.
                  </li>
                  <li className="rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2">
                    Update task progress from Not Started through Completed.
                  </li>
                  <li className="rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2">
                    Upload PDF, JPG, or PNG completion reports and comment on tasks.
                  </li>
                </ul>
              ) : loading ? (
                <div className="space-y-3" aria-label="Loading team members">
                  {[1, 2, 3].map((item) => (
                    <div
                      key={item}
                      className="h-12 animate-pulse rounded-lg bg-zinc-100"
                    />
                  ))}
                </div>
              ) : users.length === 0 ? (
                <p className="py-6 text-center text-sm text-zinc-500">
                  No users found.
                </p>
              ) : (
                <ul className="max-h-80 divide-y divide-zinc-100 overflow-y-auto">
                  {users.map((member) => {
                    const isSelf = member.id === user?.id;
                    const active = member.isActive !== false;
                    return (
                      <li
                        key={member.id}
                        className="flex items-center justify-between gap-2 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {member.profileImage?.secure_url ? (
                            <img
                              src={member.profileImage.secure_url}
                              alt={member.fullName}
                              className="size-8 rounded-full border border-zinc-200 object-cover"
                            />
                          ) : (
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-xs font-semibold text-white">
                              {member.fullName?.[0]?.toUpperCase() || 'U'}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-zinc-900">
                              {member.fullName}
                            </p>
                            <p className="truncate text-xs text-zinc-500">
                              {member.email}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <Badge variant="outline" className="text-[10px]">
                            {member.role}
                          </Badge>
                          {isAdmin && !isSelf && (
                            <button
                              type="button"
                              disabled={userActionBusy === member.id}
                              onClick={() => void handleToggleUserActive(member)}
                              className={cn(
                                'rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors',
                                active
                                  ? 'border-zinc-200 bg-white text-zinc-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              )}
                            >
                              {active ? 'Deactivate' : 'Activate'}
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <ActivityFeed />
      </div>

      <TaskDetailsModal
        task={detailsTask}
        onClose={() => setDetailsTask(null)}
        onEdit={canCreateOrEdit ? (task) => setEditingTask(task) : undefined}
        onTaskUpdated={handleReportUpdated}
      />

      {editingTask && canCreateOrEdit && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit task"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto">
            <CreateTaskForm
              editingTask={editingTask}
              onTaskUpdated={handleTaskUpdated}
              onCancelEdit={() => setEditingTask(null)}
              employees={employeeOptions}
              assigneeUsers={users}
              teams={teams}
              projects={projects}
            />
          </div>
        </div>
      )}
    </main>
  );
}
