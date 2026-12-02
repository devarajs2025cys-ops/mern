import { useEffect, useState } from 'react';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import CreateTaskForm from '@/components/CreateTaskForm';
import FileUpload from '@/components/FileUpload';
import TaskDetailsModal from '@/components/TaskDetailsModal';
import { Badge } from '@/components/ui/badge';
import { deleteTask, extractApiError, fetchTasks, fetchUsers } from '@/lib/api';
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
  const [tasks, setTasks] = useState([]);
  const [employees, setEmployees] = useState(EMPLOYEES);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [lastSubmitted, setLastSubmitted] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [detailsTask, setDetailsTask] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([fetchTasks(), fetchUsers()])
      .then(([tasksData, usersData]) => {
        if (!active) return;
        setTasks(Array.isArray(tasksData) ? tasksData : []);
        if (Array.isArray(usersData) && usersData.length > 0) {
          const names = Array.from(
            new Set([...usersData.map((u) => u.fullName), ...EMPLOYEES])
          );
          setEmployees(names);
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(extractApiError(err, 'Unable to load saved tasks from MongoDB.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleTaskCreated = (savedTask) => {
    setTasks((prev) => [savedTask, ...prev]);
    setLastSubmitted(savedTask);
  };

  const handleTaskUpdated = (updatedTask) => {
    const updatedId = updatedTask.id || updatedTask._id;
    setTasks((prev) =>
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
    setTasks((prev) =>
      prev.map((item) => ((item.id || item._id) === updatedId ? updatedTask : item))
    );
    setDetailsTask((prev) =>
      prev && (prev.id || prev._id) === updatedId ? updatedTask : prev
    );
    setEditingTask((prev) =>
      prev && (prev.id || prev._id) === updatedId ? updatedTask : prev
    );
  };

  const handleStartEdit = (task) => {
    setEditingTask(task);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteTask = async (taskId) => {
    setBusyId(taskId);
    setLoadError('');
    try {
      await deleteTask(taskId);
      setTasks((prev) => prev.filter((item) => (item.id || item._id) !== taskId));
      if ((editingTask?.id || editingTask?._id) === taskId) {
        setEditingTask(null);
      }
      if ((detailsTask?.id || detailsTask?._id) === taskId) {
        setDetailsTask(null);
      }
    } catch (err) {
      setLoadError(extractApiError(err, 'Could not delete task.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main className="min-h-[calc(100svh-140px)] bg-zinc-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Tasks</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Create, edit, and manage tasks persisted in MongoDB.
          </p>
        </div>

        <CreateTaskForm
          onTaskCreated={handleTaskCreated}
          onTaskUpdated={handleTaskUpdated}
          editingTask={editingTask}
          onCancelEdit={() => setEditingTask(null)}
          lastSubmitted={lastSubmitted}
          employees={employees}
        />

        {loadError && (
          <p role="alert" className="text-xs font-medium text-rose-600">
            {loadError}
          </p>
        )}

        {!loading && tasks.length > 0 && (
          <section className="space-y-3" aria-label="Saved tasks">
            <h2 className="text-sm font-semibold text-zinc-700">
              Saved Tasks ({tasks.length})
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
                        onClick={() => setDetailsTask(task)}
                        aria-label={`View details for ${task.title}`}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                      >
                        <Eye className="size-3.5" aria-hidden="true" />
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartEdit(task)}
                        aria-label={`Edit ${task.title}`}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Edit
                      </button>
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
        onEdit={handleStartEdit}
        onTaskUpdated={handleReportUpdated}
      />
    </main>
  );
}
