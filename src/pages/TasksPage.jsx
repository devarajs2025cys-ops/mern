import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import CreateTaskForm from '@/components/CreateTaskForm';
import FileUpload from '@/components/FileUpload';
import TaskDetailsModal from '@/components/TaskDetailsModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { useSocket } from '@/hooks/useSocket';
import {
  deleteTask,
  extractApiError,
  fetchEmployees,
  fetchProjects,
  fetchTasks,
  fetchTeams,
  fetchUsers,
  updateTaskProgress,
} from '@/lib/api';
import {
  EMPLOYEES,
  PRIORITY_VARIANTS,
  STATUS_VARIANTS,
  TASK_STATUSES,
  getTaskProgressOptions,
} from '@/lib/taskSchema';

const PAGE_LIMIT = 8;

export default function TasksPage() {
  const { user, loading: authLoading, isAuthenticated } = useAuth();
  const { subscribe } = useSocket();
  const [metaState, setMetaState] = useState({
    ownerKey: '',
    assigneeUsers: [],
    teams: [],
    projects: [],
  });
  const [listState, setListState] = useState({
    tasks: [],
    total: 0,
    page: 1,
    totalPages: 1,
    loading: true,
    error: '',
  });
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);

  const [lastSubmitted, setLastSubmitted] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [detailsTask, setDetailsTask] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const role = user?.role || 'Employee';
  const activeOwnerKey = user?.id ? `${user.id}:${role}` : '';
  const isAdmin = role === 'Admin';
  const isManager = role === 'Manager';
  const canCreateOrEdit = isAdmin || isManager;

  const isSynced = Boolean(activeOwnerKey) && metaState.ownerKey === activeOwnerKey;
  const assigneeUsers = isSynced ? metaState.assigneeUsers : [];
  const teams = isSynced ? metaState.teams : [];
  const projects = isSynced ? metaState.projects : [];
  const employees =
    assigneeUsers.length > 0
      ? assigneeUsers.map((u) => u.fullName)
      : EMPLOYEES;

  const projectNameMap = new Map(projects.map((p) => [p.id, p.name]));
  const teamNameMap = new Map(teams.map((t) => [t.id, t.name]));

  const reloadTasks = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      const normalized = searchInput.trim();
      setAppliedSearch((prev) => {
        if (prev !== normalized) setPage(1);
        return normalized;
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (authLoading || !isAuthenticated || !activeOwnerKey) return;

    let active = true;
    Promise.all([
      isAdmin
        ? fetchUsers()
        : isManager
          ? fetchEmployees()
          : Promise.resolve([]),
      fetchTeams().catch(() => []),
      fetchProjects().catch(() => []),
    ])
      .then(([usersData, teamsData, projectsData]) => {
        if (!active) return;
        setMetaState({
          ownerKey: activeOwnerKey,
          assigneeUsers: Array.isArray(usersData) ? usersData : [],
          teams: Array.isArray(teamsData) ? teamsData : [],
          projects: Array.isArray(projectsData) ? projectsData : [],
        });
      })
      .catch(() => {
        if (!active) return;
        setMetaState({
          ownerKey: activeOwnerKey,
          assigneeUsers: [],
          teams: [],
          projects: [],
        });
      });

    return () => {
      active = false;
    };
  }, [activeOwnerKey, authLoading, isAuthenticated, isAdmin, isManager]);

  useEffect(() => {
    if (authLoading || !isAuthenticated || !activeOwnerKey) return;

    let active = true;
    const params = {
      paginated: true,
      page,
      limit: PAGE_LIMIT,
      ...(appliedSearch ? { search: appliedSearch } : {}),
      ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
      ...(priorityFilter !== 'all' ? { priority: priorityFilter } : {}),
      ...(projectFilter !== 'all' ? { project: projectFilter } : {}),
      ...(overdueOnly ? { overdue: true } : {}),
    };

    fetchTasks(params)
      .then((res) => {
        if (!active) return;
        const tasksList = Array.isArray(res) ? res : res?.tasks || [];
        setListState({
          tasks: tasksList,
          total: Array.isArray(res) ? res.length : Number(res?.total || 0),
          page: Array.isArray(res) ? 1 : Number(res?.page || page),
          totalPages: Array.isArray(res) ? 1 : Number(res?.totalPages || 1),
          loading: false,
          error: '',
        });
      })
      .catch((err) => {
        if (!active) return;
        setListState((prev) => ({
          ...prev,
          loading: false,
          error: extractApiError(err, 'Unable to load saved tasks from MongoDB.'),
        }));
      });

    return () => {
      active = false;
    };
  }, [
    activeOwnerKey,
    authLoading,
    isAuthenticated,
    appliedSearch,
    statusFilter,
    priorityFilter,
    projectFilter,
    overdueOnly,
    page,
    refreshTick,
  ]);

  useEffect(() => {
    if (!activeOwnerKey) return undefined;

    const onUpdated = (incoming) => {
      const incomingId = incoming?.id || incoming?._id;
      if (!incomingId) return;
      setDetailsTask((prev) =>
        prev && (prev.id || prev._id) === incomingId ? incoming : prev
      );
      reloadTasks();
    };

    const onDeleted = (payload) => {
      const deletedId = payload?.id;
      if (!deletedId) return;
      setDetailsTask((prev) =>
        prev && (prev.id || prev._id) === deletedId ? null : prev
      );
      reloadTasks();
    };

    const unsubs = [
      subscribe('task:created', reloadTasks),
      subscribe('task:updated', onUpdated),
      subscribe('task:deleted', onDeleted),
      subscribe('project:created', () => reloadTasks()),
      subscribe('project:updated', () => reloadTasks()),
    ];
    return () => unsubs.forEach((off) => off());
  }, [activeOwnerKey, subscribe, reloadTasks]);

  const handleTaskCreated = (savedTask) => {
    setLastSubmitted(savedTask);
    setPage(1);
    reloadTasks();
  };

  const handleTaskUpdated = (updatedTask) => {
    const updatedId = updatedTask.id || updatedTask._id;
    setListState((prev) => ({
      ...prev,
      error: '',
      tasks: prev.tasks.map((item) =>
        (item.id || item._id) === updatedId ? updatedTask : item
      ),
    }));
    setDetailsTask((prev) =>
      prev && (prev.id || prev._id) === updatedId ? updatedTask : prev
    );
    setEditingTask(null);
    setLastSubmitted(updatedTask);
    reloadTasks();
  };

  const handleReportUpdated = (updatedTask) => {
    const updatedId = updatedTask.id || updatedTask._id;
    setListState((prev) => ({
      ...prev,
      error: '',
      tasks: prev.tasks.map((item) =>
        (item.id || item._id) === updatedId ? updatedTask : item
      ),
    }));
    setDetailsTask((prev) =>
      prev && (prev.id || prev._id) === updatedId ? updatedTask : prev
    );
    setEditingTask((prev) =>
      prev && (prev.id || prev._id) === updatedId ? updatedTask : prev
    );
  };

  const handleProgressChange = async (task, nextStatus) => {
    const taskId = task.id || task._id;
    if (!taskId || nextStatus === task.status) return;
    setBusyId(taskId);
    try {
      const updated = await updateTaskProgress(taskId, nextStatus);
      handleReportUpdated(updated);
      reloadTasks();
    } catch (err) {
      setListState((prev) => ({
        ...prev,
        error: extractApiError(err, 'Could not update task progress.'),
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
      if ((editingTask?.id || editingTask?._id) === taskId) {
        setEditingTask(null);
      }
      if ((detailsTask?.id || detailsTask?._id) === taskId) {
        setDetailsTask(null);
      }
      if (listState.tasks.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        reloadTasks();
      }
    } catch (err) {
      setListState((prev) => ({
        ...prev,
        error: extractApiError(err, 'Could not delete task.'),
      }));
    } finally {
      setBusyId(null);
    }
  };

  const hasActiveFilters =
    Boolean(appliedSearch) ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    projectFilter !== 'all' ||
    overdueOnly;

  const resetFilters = () => {
    setSearchInput('');
    setAppliedSearch('');
    setStatusFilter('all');
    setPriorityFilter('all');
    setProjectFilter('all');
    setOverdueOnly(false);
    setPage(1);
  };

  return (
    <main className="min-h-[calc(100svh-140px)] bg-zinc-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Tasks</h1>
            {user?.role && <Badge variant="neutral">{role}</Badge>}
          </div>
          <p className="mt-1 text-sm text-zinc-600">
            {canCreateOrEdit
              ? 'Create, filter, assign, and manage tasks across your projects and teams.'
              : 'Filter and update progress on your assigned tasks below.'}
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
            teams={teams}
            projects={projects}
          />
        )}

        <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-48 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search title, description, assignee..."
                aria-label="Search tasks"
                className="h-9 pl-8 text-xs"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by status"
              className="h-9 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-700 outline-none focus:border-zinc-900"
            >
              <option value="all">All Statuses</option>
              {TASK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by priority"
              className="h-9 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-700 outline-none focus:border-zinc-900"
            >
              <option value="all">All Priorities</option>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>

            {projects.length > 0 && (
              <select
                value={projectFilter}
                onChange={(e) => {
                  setProjectFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by project"
                className="h-9 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-700 outline-none focus:border-zinc-900"
              >
                <option value="all">All Projects</option>
                <option value="unassigned">Unassigned to Project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-700">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => {
                  setOverdueOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-3.5 w-3.5 accent-zinc-900"
              />
              Overdue
            </label>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-9 gap-1 px-2 text-xs text-zinc-600"
              >
                <RotateCcw className="size-3.5" />
                Reset
              </Button>
            )}
          </div>
        </section>

        {listState.error && (
          <p role="alert" className="text-xs font-medium text-rose-600">
            {listState.error}
          </p>
        )}

        {listState.loading && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-zinc-200/70" />
            ))}
          </div>
        )}

        {!listState.loading && listState.tasks.length === 0 && !listState.error && (
          <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center text-sm text-zinc-500 shadow-xs">
            {hasActiveFilters
              ? 'No tasks match your current filters.'
              : 'No tasks assigned to your account yet.'}
          </div>
        )}

        {!listState.loading && listState.tasks.length > 0 && (
          <section className="space-y-3" aria-label="Saved tasks">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-700">
                {isAdmin ? 'All Tasks' : 'Your Assigned Tasks'} ({listState.total})
              </h2>
              <span className="text-xs text-zinc-500">
                Page {listState.page} of {listState.totalPages}
              </span>
            </div>

            {listState.tasks.map((task) => {
              const taskId = task.id || task._id;
              const progressOptions = getTaskProgressOptions(task.status);
              const projectLabel = task.project
                ? projectNameMap.get(String(task.project))
                : '';
              const teamLabel = task.team ? teamNameMap.get(String(task.team)) : '';

              return (
                <div
                  key={taskId}
                  className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-zinc-900">
                          {task.title}
                        </h3>
                        {projectLabel && (
                          <Badge variant="outline" className="text-[10px]">
                            {projectLabel}
                          </Badge>
                        )}
                        {teamLabel && (
                          <Badge variant="secondary" className="text-[10px]">
                            {teamLabel}
                          </Badge>
                        )}
                      </div>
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
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        aria-label={`Progress for ${task.title}`}
                        value={task.status}
                        disabled={busyId === taskId}
                        onChange={(e) => handleProgressChange(task, e.target.value)}
                        className="h-7 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs font-medium text-zinc-800 outline-none focus-visible:border-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900/15 disabled:opacity-50"
                      >
                        {progressOptions.map((statusOption) => (
                          <option key={statusOption} value={statusOption}>
                            {statusOption}
                          </option>
                        ))}
                      </select>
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

            {listState.totalPages > 1 && (
              <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-4 py-3 text-xs text-zinc-500">
                <span>
                  Page {listState.page} of {listState.totalPages} ({listState.total}{' '}
                  matching tasks)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={listState.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-8 gap-1 px-2.5 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={listState.page >= listState.totalPages}
                    onClick={() =>
                      setPage((p) => Math.min(listState.totalPages, p + 1))
                    }
                    className="h-8 gap-1 px-2.5 text-xs"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}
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
