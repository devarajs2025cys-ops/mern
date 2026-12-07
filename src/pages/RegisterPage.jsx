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

export default function RegisterPage() {
  const { isAuthenticated, register } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Employee');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await register({ fullName, email, password, role });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Registration failed.'));
    } finally {
      setSubmitting(false);
    }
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
            <CardTitle className="text-2xl font-bold text-zinc-900">
              Create account
            </CardTitle>
            <CardDescription className="mt-1 text-zinc-500">
              Fill in your details to get started.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-1.5">
              <Label htmlFor="register-full-name" className="text-zinc-700">
                Full Name
              </Label>
              <Input
                id="register-full-name"
                name="fullName"
                type="text"
                autoComplete="name"
                placeholder="Alex Rivera"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="h-10 border-zinc-300 focus-visible:border-zinc-900 focus-visible:ring-zinc-900/15"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-email" className="text-zinc-700">
                Email
              </Label>
              <Input
                id="register-email"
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
              <Label htmlFor="register-role" className="text-zinc-700">
                Role
              </Label>
              <select
                id="register-role"
                name="role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-xs outline-none focus-visible:border-zinc-900 focus-visible:ring-3 focus-visible:ring-zinc-900/15"
              >
                <option value="Employee">Employee</option>
                <option value="Manager">Manager</option>
                <option value="Admin">Admin</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-password" className="text-zinc-700">
                Password
              </Label>
              <Input
                id="register-password"
                name="password"
                type="password"
                autoComplete="new-password"
                placeholder="Minimum 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="h-10 border-zinc-300 focus-visible:border-zinc-900 focus-visible:ring-zinc-900/15"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-confirm-password" className="text-zinc-700">
                Confirm Password
              </Label>
              <Input
                id="register-confirm-password"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="h-10 border-zinc-300 focus-visible:border-zinc-900 focus-visible:ring-zinc-900/15"
              />
            </div>

            <Button
              type="submit"
              disabled={submitting}
              className="h-10 w-full bg-zinc-900 text-sm font-semibold text-white hover:bg-zinc-800"
            >
              {submitting ? 'Creating account...' : 'Create Account'}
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
        </CardContent>

        <CardFooter className="justify-center border-t border-zinc-100 pt-4 text-sm text-zinc-600">
          <span>
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-zinc-900 underline-offset-4 hover:underline"
            >
              Login here
            </Link>
          </span>
        </CardFooter>
      </Card>
    </main>
  );
}
