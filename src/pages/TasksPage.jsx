import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { CheckCircle2, Circle, Eye, Pencil, Trash2 } from 'lucide-react';
import CreateTaskForm from '@/components/CreateTaskForm';
import FileUpload from '@/components/FileUpload';
import TaskDetailsModal from '@/components/TaskDetailsModal';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/hooks/useAuth';
import {
  deleteTask,
  extractApiError,
  fetchEmployees,
  fetchTasks,
  fetchUsers,
  toggleTaskStatus,
} from '@/lib/api';
import { EMPLOYEES } from '@/lib/taskSchema';

const PRIORITY_VARIANTS = {
  Low: 'secondary',
  Medium: 'warning',
  High: 'destructive',
};

const STATUS_VARIANTS = {
  Pending: 'outline',
  'In Progress': 'neutral',
  Completed: 'success',
};

export default function TasksPage() {
  const { user, loading: authLoading, isAuthenticated } = useAuth();
  const [dataState, setDataState] = useState({
    ownerKey: '',
    tasks: [],
    assigneeUsers: [],
    error: '',
  });
  const [lastSubmitted, setLastSubmitted] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [detailsTask, setDetailsTask] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const role = user?.role || 'Employee';
  const activeOwnerKey = user?.id ? `${user.id}:${role}` : '';
  const isAdmin = role === 'Admin';
  const isManager = role === 'Manager';
  const canCreateOrEdit = isAdmin || isManager;

  const isSynced = Boolean(activeOwnerKey) && dataState.ownerKey === activeOwnerKey;
  const tasks = isSynced ? dataState.tasks : [];
  const assigneeUsers = isSynced ? dataState.assigneeUsers : [];
  const employees =
    assigneeUsers.length > 0
      ? assigneeUsers.map((u) => u.fullName)
      : EMPLOYEES;
  const loadError = isSynced ? dataState.error : '';
  const loading = Boolean(authLoading || (isAuthenticated && !isSynced));

  useEffect(() => {
    if (authLoading || !isAuthenticated || !activeOwnerKey) return;

    let active = true;
    Promise.all([
      fetchTasks(),
      isAdmin
        ? fetchUsers()
        : isManager
          ? fetchEmployees()
          : Promise.resolve([]),
    ])
      .then(([tasksData, usersData]) => {
        if (!active) return;
        setDataState({
          ownerKey: activeOwnerKey,
          tasks: Array.isArray(tasksData) ? tasksData : [],
          assigneeUsers: Array.isArray(usersData) ? usersData : [],
          error: '',
        });
      })
      .catch((err) => {
        if (!active) return;
        setDataState({
          ownerKey: activeOwnerKey,
          tasks: [],
          assigneeUsers: [],
          error: extractApiError(err, 'Unable to load saved tasks from MongoDB.'),
        });
      });
    return () => {
      active = false;
    };
  }, [activeOwnerKey, authLoading, isAuthenticated, isAdmin, isManager]);

  if (!authLoading && !isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const updateTasksList = (updater) => {
    setDataState((prev) => {
      if (prev.ownerKey !== activeOwnerKey) return prev;
      return { ...prev, error: '', tasks: updater(prev.tasks) };
    });
  };

  const handleTaskCreated = (savedTask) => {
    updateTasksList((prev) => [savedTask, ...prev]);
    setLastSubmitted(savedTask);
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
    setLastSubmitted(updatedTask);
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

  const handleToggleStatus = async (task) => {
    const taskId = task.id || task._id;
    setBusyId(taskId);
    try {
      const updated = await toggleTaskStatus(taskId, !task.completed);
      handleReportUpdated(updated);
    } catch (err) {
      setDataState((prev) => ({
        ...prev,
        ownerKey: activeOwnerKey,
        error: extractApiError(err, 'Could not update task status.'),
      }));
    } finally {
      setBusyId(null);
    }
  };

  const handleStartEdit = (task) => {
    setEditingTask(task);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteTask = async (taskId) => {
    setBusyId(taskId);
    try {
      await deleteTask(taskId);
      updateTasksList((prev) => prev.filter((item) => (item.id || item._id) !== taskId));
      if ((editingTask?.id || editingTask?._id) === taskId) {
        setEditingTask(null);
      }
      if ((detailsTask?.id || detailsTask?._id) === taskId) {
        setDetailsTask(null);
      }
    } catch (err) {
      setDataState((prev) => ({
        ...prev,
        ownerKey: activeOwnerKey,
        error: extractApiError(err, 'Could not delete task.'),
      }));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main className="min-h-[calc(100svh-140px)] bg-zinc-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-xl space-y-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Tasks</h1>
            {user?.role && <Badge variant="neutral">{role}</Badge>}
          </div>
          <p className="mt-1 text-sm text-zinc-600">
            {canCreateOrEdit
              ? 'Create, assign, and manage tasks persisted in MongoDB.'
              : 'Showing only tasks assigned to your account.'}
          </p>
        </div>

        {canCreateOrEdit && (
          <CreateTaskForm
            onTaskCreated={handleTaskCreated}
            onTaskUpdated={handleTaskUpdated}
            editingTask={editingTask}
            onCancelEdit={() => setEditingTask(null)}
            lastSubmitted={lastSubmitted && isSynced ? lastSubmitted : null}
            employees={employees}
            assigneeUsers={assigneeUsers}
          />
        )}

        {loadError && (
          <p role="alert" className="text-xs font-medium text-rose-600">
            {loadError}
          </p>
        )}

        {!loading && tasks.length === 0 && !loadError && (
          <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center text-sm text-zinc-500 shadow-xs">
            No tasks assigned to your account yet.
          </div>
        )}

        {!loading && tasks.length > 0 && (
          <section className="space-y-3" aria-label="Saved tasks">
            <h2 className="text-sm font-semibold text-zinc-700">
              {isAdmin ? 'All Tasks' : 'Your Assigned Tasks'} ({tasks.length})
            </h2>
            {tasks.map((task) => {
              const taskId = task.id || task._id;
              return (
                <div
                  key={taskId}
                  className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-zinc-900">{task.title}</h3>
                      <p className="mt-1 text-xs text-zinc-600">{task.description}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge variant={PRIORITY_VARIANTS[task.priority] || 'secondary'}>
                        {task.priority}
                      </Badge>
                      <Badge variant={STATUS_VARIANTS[task.status] || 'outline'}>
                        {task.status}
                      </Badge>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-2.5">
                    <p className="text-xs text-zinc-500">
                      {task.assignedEmployee} &bull; Due {task.dueDate}
                    </p>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busyId === taskId}
                        onClick={() => handleToggleStatus(task)}
                        aria-label={
                          task.completed
                            ? `Reopen ${task.title}`
                            : `Mark ${task.title} completed`
                        }
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50"
                      >
                        {task.completed ? (
                          <CheckCircle2
                            className="size-3.5 text-emerald-600"
                            aria-hidden="true"
                          />
                        ) : (
                          <Circle className="size-3.5 text-zinc-400" aria-hidden="true" />
                        )}
                        {task.completed ? 'Completed' : 'Complete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailsTask(task)}
                        aria-label={`View details for ${task.title}`}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                      >
                        <Eye className="size-3.5" aria-hidden="true" />
                        Details
                      </button>
                      {canCreateOrEdit && (
                        <button
                          type="button"
                          onClick={() => handleStartEdit(task)}
                          aria-label={`Edit ${task.title}`}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          Edit
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={busyId === taskId}
                          onClick={() => handleDeleteTask(taskId)}
                          aria-label={`Delete ${task.title}`}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  <FileUpload task={task} onTaskUpdated={handleReportUpdated} compact />
                </div>
              );
            })}
          </section>
        )}
      </div>

      <TaskDetailsModal
        task={detailsTask}
        onClose={() => setDetailsTask(null)}
        onEdit={canCreateOrEdit ? handleStartEdit : undefined}
        onTaskUpdated={handleReportUpdated}
      />
    </main>
  );
}
