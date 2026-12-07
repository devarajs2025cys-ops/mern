import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import AppLogo from '@/components/AppLogo';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { extractApiError } from '@/lib/api';

export default function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const [forgotNotice, setForgotNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setForgotNotice('');
    setSubmitting(true);

    try {
      await login(role ? { email, password, role } : { email, password });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Sign in failed.'));
    } finally {
      setSubmitting(false);
    }
  }

  function handleForgotPassword(event) {
    event.preventDefault();
    setError('');
    setForgotNotice(
      email
        ? `Password reset link sent to ${email}.`
        : 'Enter your email above to request a password reset.'
    );
  }

  return (
    <main className="flex min-h-[calc(100svh-140px)] items-center justify-center bg-zinc-50 px-4 py-12 text-zinc-900">
      <Card className="w-full max-w-md border-zinc-200 bg-white shadow-sm">
        <CardHeader className="space-y-3">
          <div className="flex items-center gap-2.5">
            <AppLogo className="size-9" />
            <span className="text-base font-semibold text-zinc-900">PulseWorks-AI</span>
          </div>
          <div>
            <CardTitle className="text-2xl font-bold text-zinc-900">Sign in</CardTitle>
            <CardDescription className="mt-1 text-zinc-500">
              Enter your email and password to continue.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-1.5">
              <Label htmlFor="login-email" className="text-zinc-700">
                Email
              </Label>
              <Input
                id="login-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="alex@pulseworks.ai"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-10 border-zinc-300 focus-visible:border-zinc-900 focus-visible:ring-zinc-900/15"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="login-password" className="text-zinc-700">
                  Password
                </Label>
                <a
                  href="#forgot-password"
                  onClick={handleForgotPassword}
                  className="text-xs font-medium text-zinc-600 hover:text-zinc-900 hover:underline"
                >
                  Forgot Password?
                </a>
              </div>
              <Input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="h-10 border-zinc-300 focus-visible:border-zinc-900 focus-visible:ring-zinc-900/15"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-role" className="text-zinc-700">
                Role <span className="font-normal text-zinc-400">(optional)</span>
              </Label>
              <select
                id="login-role"
                name="role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-xs outline-none focus-visible:border-zinc-900 focus-visible:ring-3 focus-visible:ring-zinc-900/15"
              >
                <option value="">Use account role (Auto)</option>
                <option value="Employee">Employee</option>
                <option value="Manager">Manager</option>
                <option value="Admin">Admin</option>
              </select>
            </div>

            <Button
              type="submit"
              disabled={submitting}
              className="h-10 w-full bg-zinc-900 text-sm font-semibold text-white hover:bg-zinc-800"
            >
              {submitting ? 'Signing in...' : 'Login'}
            </Button>
          </form>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              <AlertCircle className="size-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {forgotNotice && (
            <p
              role="status"
              className="mt-4 rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-2 text-xs font-medium text-zinc-800"
            >
              {forgotNotice}
            </p>
          )}
        </CardContent>

        <CardFooter className="justify-center border-t border-zinc-100 pt-4 text-sm text-zinc-600">
          <span>
            New here?{' '}
            <Link
              to="/register"
              className="font-semibold text-zinc-900 underline-offset-4 hover:underline"
            >
              Create an account
            </Link>
          </span>
        </CardFooter>
      </Card>
    </main>
  );
}
