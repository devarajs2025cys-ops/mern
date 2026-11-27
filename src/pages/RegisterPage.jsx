import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertCircle, CheckCircle2 } from 'lucide-react';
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

export default function RegisterPage() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [createdMessage, setCreatedMessage] = useState('');

  function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setCreatedMessage('');

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match. Please verify both fields.');
      return;
    }

    setCreatedMessage(`Account created for ${fullName} (${email}).`);
  }

  return (
    <main className="flex min-h-[calc(100svh-140px)] items-center justify-center bg-slate-50 px-4 py-12 text-slate-900">
      <Card className="w-full max-w-md border-slate-200 bg-white shadow-xl shadow-slate-200/60">
        <CardHeader className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Activity aria-hidden="true" className="size-5" />
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              PulseWorks-AI
            </span>
          </div>
          <div>
            <CardTitle className="text-2xl font-bold text-slate-900">
              Create your account
            </CardTitle>
            <CardDescription className="mt-1 text-slate-500">
              Join PulseWorks-AI to manage tasks and collaborate with your team.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <Label htmlFor="register-full-name" className="text-slate-700">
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
                className="h-11 border-slate-300 focus-visible:border-indigo-500 focus-visible:ring-indigo-500/20"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="register-email" className="text-slate-700">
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
                className="h-11 border-slate-300 focus-visible:border-indigo-500 focus-visible:ring-indigo-500/20"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="register-password" className="text-slate-700">
                Password
              </Label>
              <Input
                id="register-password"
                name="password"
                type="password"
                autoComplete="new-password"
                placeholder="Create a password (min 6 chars)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="h-11 border-slate-300 focus-visible:border-indigo-500 focus-visible:ring-indigo-500/20"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="register-confirm-password" className="text-slate-700">
                Confirm Password
              </Label>
              <Input
                id="register-confirm-password"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="h-11 border-slate-300 focus-visible:border-indigo-500 focus-visible:ring-indigo-500/20"
              />
            </div>

            <Button
              type="submit"
              className="h-11 w-full bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Create Account
            </Button>
          </form>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
            >
              <AlertCircle className="size-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {createdMessage && (
            <div
              role="status"
              className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-800"
            >
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
              <span>{createdMessage}</span>
            </div>
          )}
        </CardContent>

        <CardFooter className="justify-center border-t border-slate-100 pt-5 text-sm text-slate-600">
          <span>
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-indigo-600 hover:text-indigo-700 hover:underline"
            >
              Login here
            </Link>
          </span>
        </CardFooter>
      </Card>
    </main>
  );
}
