import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, CheckCircle2 } from 'lucide-react';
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

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [forgotNotice, setForgotNotice] = useState('');

  function handleSubmit(event) {
    event.preventDefault();
    setForgotNotice('');
    setStatusMessage(`Signed in as ${email}. Welcome back to PulseWorks-AI!`);
  }

  function handleForgotPassword(event) {
    event.preventDefault();
    setStatusMessage('');
    setForgotNotice(
      email
        ? `Password reset instructions have been queued for ${email}.`
        : 'Enter your email address above, then click Forgot Password to request a reset link.'
    );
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
            <CardTitle className="text-2xl font-bold text-slate-900">Welcome back</CardTitle>
            <CardDescription className="mt-1 text-slate-500">
              Sign in with your email and password to access your workspace.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <Label htmlFor="login-email" className="text-slate-700">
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
                className="h-11 border-slate-300 focus-visible:border-indigo-500 focus-visible:ring-indigo-500/20"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="login-password" className="text-slate-700">
                  Password
                </Label>
                <a
                  href="#forgot-password"
                  onClick={handleForgotPassword}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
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
                className="h-11 border-slate-300 focus-visible:border-indigo-500 focus-visible:ring-indigo-500/20"
              />
            </div>

            <Button
              type="submit"
              className="h-11 w-full bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Login
            </Button>
          </form>

          {statusMessage && (
            <div
              role="status"
              className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-800"
            >
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
              <span>{statusMessage}</span>
            </div>
          )}

          {forgotNotice && (
            <p
              role="status"
              className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2.5 text-xs font-medium text-indigo-800"
            >
              {forgotNotice}
            </p>
          )}
        </CardContent>

        <CardFooter className="justify-center border-t border-slate-100 pt-5 text-sm text-slate-600">
          <span>
            Don&apos;t have an account?{' '}
            <Link
              to="/register"
              className="font-semibold text-indigo-600 hover:text-indigo-700 hover:underline"
            >
              Register here
            </Link>
          </span>
        </CardFooter>
      </Card>
    </main>
  );
}
