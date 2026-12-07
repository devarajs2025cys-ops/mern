import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Eye,
  FileText,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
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
import { useAuth } from '@/hooks/useAuth';
import {
  deleteTask,
  extractApiError,
  fetchEmployees,
  fetchTasks,
  fetchUsers,
  toggleTaskStatus,
  updateTaskProgress,
} from '@/lib/api';
import { EMPLOYEES, getTaskProgressOptions } from '@/lib/taskSchema';
import { cn } from '@/lib/utils';

async function fetchDashboardPayload(role) {
  const [tasksData, directoryData] = await Promise.all([
    fetchTasks(),
    role === 'Admin'
      ? fetchUsers()
      : role === 'Manager'
        ? fetchEmployees()
        : Promise.resolve([]),
  ]);
  return {
    tasks: Array.isArray(tasksData) ? tasksData : [],
    users: Array.isArray(directoryData) ? directoryData : [],
  };
}

export default function DashboardPage() {
  const { user, loading: authLoading, isAuthenticated } = useAuth();
  const [dataState, setDataState] = useState({
    ownerKey: '',
    tasks: [],
    users: [],
    error: '',
  });
  const [busyId, setBusyId] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [detailsTask, setDetailsTask] = useState(null);

  const role = user?.role || 'Employee';
  const activeOwnerKey = user?.id ? `${user.id}:${role}` : '';
  const isAdmin = role === 'Admin';
  const isManager = role === 'Manager';
  const canCreateOrEdit = isAdmin || isManager;

  const isSynced = Boolean(activeOwnerKey) && dataState.ownerKey === activeOwnerKey;
  const tasks = isSynced ? dataState.tasks : [];
  const users = isSynced ? dataState.users : [];
  const error = isSynced ? dataState.error : '';
  const loading = Boolean(authLoading || (isAuthenticated && !isSynced));

  const loadDashboardData = useCallback(async () => {
    if (!isAuthenticated || !activeOwnerKey) return;
    try {
      const data = await fetchDashboardPayload(role);
      setDataState({
        ownerKey: activeOwnerKey,
        tasks: data.tasks,
        users: data.users,
        error: '',
      });
    } catch (err) {
      setDataState((prev) => ({
        ownerKey: activeOwnerKey,
        tasks: prev.ownerKey === activeOwnerKey ? prev.tasks : [],
        users: prev.ownerKey === activeOwnerKey ? prev.users : [],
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
          tasks: data.tasks,
          users: data.users,
          error: '',
        });
      })
      .catch((err) => {
        if (!active) return;
        setDataState({
          ownerKey: activeOwnerKey,
          tasks: [],
          users: [],
          error: extractApiError(err, 'Failed to fetch dashboard data from MongoDB API.'),
        });
      });
    return () => {
      active = false;
    };
  }, [activeOwnerKey, authLoading, isAuthenticated, role]);

  if (!authLoading && !isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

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

  const employeeOptions =
    users.length > 0
      ? users.map((u) => u.fullName)
      : EMPLOYEES;

  const completedCount = tasks.filter((t) => t.completed).length;

  return (
    <main className="min-h-[calc(100svh-140px)] bg-zinc-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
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
                ? 'Full Admin access to all tasks and team accounts.'
                : isManager
                  ? 'Manager view for assigned team tasks and employee directory.'
                  : 'Employee view showing only tasks assigned to you.'}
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

        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="border-zinc-200 bg-white py-4 shadow-xs">
            <CardHeader className="pb-1">
              <CardDescription className="text-xs font-medium text-zinc-500">
                {isAdmin ? 'All Tasks' : 'Your Assigned Tasks'}
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-zinc-900">
                {loading ? '—' : tasks.length}
              </CardTitle>
            </CardHeader>
          </Card>

          <Card className="border-zinc-200 bg-white py-4 shadow-xs">
            <CardHeader className="pb-1">
              <CardDescription className="text-xs font-medium text-zinc-500">
                Completed
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-zinc-900">
                {loading ? '—' : completedCount}
              </CardTitle>
            </CardHeader>
          </Card>

          <Card className="border-zinc-200 bg-white py-4 shadow-xs">
            <CardHeader className="pb-1">
              <CardDescription className="text-xs font-medium text-zinc-500">
                {canCreateOrEdit ? (isAdmin ? 'All Users' : 'Employees') : 'Access Role'}
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-zinc-900">
                {loading ? '—' : canCreateOrEdit ? users.length : role}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="border-zinc-200 bg-white shadow-xs lg:col-span-7">
            <CardHeader className="border-b border-zinc-100 pb-4">
              <CardTitle className="text-base font-semibold text-zinc-900">
                {isAdmin ? 'MongoDB Tasks' : 'Your Assigned Tasks'}
              </CardTitle>
              <CardDescription className="text-xs text-zinc-500">
                Toggle completion or inspect any permitted task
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
                        className="flex items-center justify-between gap-3 py-3"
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
                  ? 'Registered users and roles in MongoDB'
                  : isManager
                    ? 'Employee accounts available for task assignment'
                    : 'Authenticated via HttpOnly JWT cookie'}
              </CardDescription>
            </CardHeader>

            <CardContent>
              {!canCreateOrEdit ? (
                <ul className="space-y-2.5 text-xs text-zinc-600">
                  <li className="rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2">
                    View and filter tasks assigned to your account.
                  </li>
                  <li className="rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2">
                    Update completion status on your permitted tasks.
                  </li>
                  <li className="rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2">
                    Upload PDF, JPG, or PNG completion reports.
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
                <ul className="divide-y divide-zinc-100">
                  {users.map((member) => (
                    <li
                      key={member.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {member.profileImage?.secure_url ? (
                          <img
                            src={member.profileImage.secure_url}
                            alt={member.fullName}
                            className="size-8 rounded-full border border-zinc-200 object-cover"
                          />
                        ) : (
                          <span className="flex size-8 items-center justify-center rounded-full bg-zinc-900 text-xs font-semibold text-white">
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
                      <Badge variant="outline" className="shrink-0 text-[11px]">
                        {member.role}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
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
            />
          </div>
        </div>
      )}
    </main>
  );
}
