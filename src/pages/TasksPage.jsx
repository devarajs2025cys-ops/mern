import { useEffect, useState } from 'react';
import CreateTaskForm from '@/components/CreateTaskForm';
import { Badge } from '@/components/ui/badge';
import { extractApiError, fetchTasks, fetchUsers } from '@/lib/api';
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

  return (
    <main className="min-h-[calc(100svh-140px)] bg-zinc-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Tasks</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Create a task below. Submitted tasks are saved in MongoDB and logged in the console.
          </p>
        </div>

        <CreateTaskForm
          onTaskCreated={handleTaskCreated}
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
            {tasks.map((task) => (
              <div
                key={task.id || task._id}
                className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-zinc-900">{task.title}</h3>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={PRIORITY_VARIANTS[task.priority] || 'secondary'}>
                      {task.priority}
                    </Badge>
                    <Badge variant={STATUS_VARIANTS[task.status] || 'outline'}>
                      {task.status}
                    </Badge>
                  </div>
                </div>
                <p className="mt-1 text-xs text-zinc-600">{task.description}</p>
                <p className="mt-2 text-xs text-zinc-500">
                  {task.assignedEmployee} &bull; Due {task.dueDate}
                </p>
              </div>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
