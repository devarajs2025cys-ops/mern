import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import { fetchMockTodos, fetchMockUsers, toggleMockTodo } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';

async function fetchDashboardPayload() {
  const [todosData, usersData] = await Promise.all([
    fetchMockTodos(6),
    fetchMockUsers(5),
  ]);
  return {
    todos: Array.isArray(todosData) ? todosData : [],
    users: Array.isArray(usersData) ? usersData : [],
  };
}

export default function DashboardPage() {
  const [todos, setTodos] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchDashboardPayload();
      setTodos(data.todos);
      setUsers(data.users);
    } catch (err) {
      setError(
        err?.message || 'Failed to fetch dashboard data from mock API.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchDashboardPayload()
      .then((data) => {
        if (!active) return;
        setTodos(data.todos);
        setUsers(data.users);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err?.message || 'Failed to fetch dashboard data from mock API.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleTodo = async (todo) => {
    setUpdatingId(todo.id);
    try {
      const nextCompleted = !todo.completed;
      await toggleMockTodo(todo.id, nextCompleted);
      setTodos((prev) =>
        prev.map((item) =>
          item.id === todo.id ? { ...item, completed: nextCompleted } : item
        )
      );
    } catch (err) {
      setError(err?.message || 'Could not update task status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const completedCount = todos.filter((t) => t.completed).length;

  return (
    <main className="min-h-[calc(100svh-140px)] bg-zinc-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
              Dashboard
            </h1>
            <p className="mt-1 text-sm text-zinc-600">
              Live tasks and team directory fetched via Axios.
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
                API Tasks
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-zinc-900">
                {loading ? '—' : todos.length}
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
                Team Members
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-zinc-900">
                {loading ? '—' : users.length}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="border-zinc-200 bg-white shadow-xs lg:col-span-7">
            <CardHeader className="border-b border-zinc-100 pb-4">
              <CardTitle className="text-base font-semibold text-zinc-900">
                Tasks Feed (Mock REST API)
              </CardTitle>
              <CardDescription className="text-xs text-zinc-500">
                Click any task to toggle completion via Axios PATCH
              </CardDescription>
            </CardHeader>

            <CardContent>
              {loading ? (
                <div className="space-y-3" aria-label="Loading tasks">
                  {[1, 2, 3, 4].map((item) => (
                    <div
                      key={item}
                      className="h-12 animate-pulse rounded-lg bg-zinc-100"
                    />
                  ))}
                </div>
              ) : todos.length === 0 ? (
                <p className="py-6 text-center text-sm text-zinc-500">
                  No tasks returned from API.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {todos.map((todo) => (
                    <li
                      key={todo.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <button
                        type="button"
                        disabled={updatingId === todo.id}
                        onClick={() => handleToggleTodo(todo)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:opacity-60"
                      >
                        {todo.completed ? (
                          <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                        ) : (
                          <Circle className="size-4 shrink-0 text-zinc-400" />
                        )}
                        <span
                          className={cn(
                            'truncate text-sm',
                            todo.completed
                              ? 'text-zinc-400 line-through'
                              : 'font-medium text-zinc-900'
                          )}
                        >
                          {todo.title}
                        </span>
                      </button>

                      <Badge
                        variant={todo.completed ? 'success' : 'outline'}
                        className="shrink-0"
                      >
                        {todo.completed ? 'Done' : 'Open'}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="border-zinc-200 bg-white shadow-xs lg:col-span-5">
            <CardHeader className="border-b border-zinc-100 pb-4">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-900">
                <Users className="size-4 text-zinc-700" aria-hidden="true" />
                Team Members
              </CardTitle>
              <CardDescription className="text-xs text-zinc-500">
                Fetched from /users endpoint
              </CardDescription>
            </CardHeader>

            <CardContent>
              {loading ? (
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
                  No team members available.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {users.map((user) => (
                    <li key={user.id} className="py-3">
                      <p className="text-sm font-medium text-zinc-900">
                        {user.name}
                      </p>
                      <p className="text-xs text-zinc-500">{user.email}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
