import { useState } from 'react';
import { Calendar, CheckCircle2, Clock, User } from 'lucide-react';
import CreateTaskForm from '@/components/CreateTaskForm';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

const INITIAL_TASKS = [
  {
    id: 'seed-1',
    title: 'Configure GitHub CI Pipeline',
    description: 'Automate lint and Vite production build checks on push to main.',
    assignedEmployee: 'Maya Chen',
    priority: 'High',
    dueDate: '2026-12-01',
    status: 'In Progress',
  },
];

const PRIORITY_VARIANTS = {
  Low: 'secondary',
  Medium: 'warning',
  High: 'destructive',
};

const STATUS_VARIANTS = {
  Pending: 'outline',
  'In Progress': 'indigo',
  Completed: 'success',
};

export default function TasksPage() {
  const [tasks, setTasks] = useState(INITIAL_TASKS);
  const [lastSubmitted, setLastSubmitted] = useState(null);

  const handleTaskCreated = (taskData) => {
    const entry = {
      id: `task-${Date.now()}`,
      ...taskData,
    };
    setTasks((prev) => [entry, ...prev]);
    setLastSubmitted(entry);
  };

  return (
    <main className="min-h-[calc(100svh-140px)] bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8">
          <Badge variant="indigo">Tasks 4 &amp; 5 • React Hook Form + Zod</Badge>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
            Task Management Studio
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Submit validated tasks below. Complete task payloads are logged to the browser console
            and added to the live queue.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <CreateTaskForm
              onTaskCreated={handleTaskCreated}
              lastSubmitted={lastSubmitted}
            />
          </div>

          <div className="lg:col-span-5">
            <Card className="border-slate-200 bg-white">
              <CardHeader className="border-b border-slate-100 pb-4">
                <CardTitle className="text-lg text-slate-900">
                  Queued Tasks ({tasks.length})
                </CardTitle>
                <CardDescription>
                  Live list of tasks submitted during this session
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{task.title}</h3>
                      <div className="flex items-center gap-1.5">
                        <Badge variant={PRIORITY_VARIANTS[task.priority] || 'secondary'}>
                          {task.priority}
                        </Badge>
                        <Badge variant={STATUS_VARIANTS[task.status] || 'outline'}>
                          {task.status}
                        </Badge>
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {task.description}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] font-medium text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <User className="size-3.5 text-indigo-600" />
                        {task.assignedEmployee}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="size-3.5 text-slate-400" />
                        Due {task.dueDate}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {task.status === 'Completed' ? (
                          <CheckCircle2 className="size-3.5 text-emerald-600" />
                        ) : (
                          <Clock className="size-3.5 text-amber-500" />
                        )}
                        {task.status}
                      </span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </main>
  );
}
