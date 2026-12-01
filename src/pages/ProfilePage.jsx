import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, LogOut } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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

export default function ProfilePage() {
  const { user, isAuthenticated, updateProfile, logout } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      await updateProfile({
        fullName,
        ...(password ? { password } : {}),
      });
      setPassword('');
      setSaved(true);
    } catch (err) {
      setError(extractApiError(err, 'Unable to update profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const initial = user?.fullName?.[0]?.toUpperCase() || 'U';

  return (
    <main className="min-h-[calc(100svh-140px)] bg-zinc-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-lg space-y-6">
        <Card className="border-zinc-200 bg-white shadow-sm">
          <CardHeader className="border-b border-zinc-100 pb-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <span className="flex size-12 items-center justify-center rounded-full bg-zinc-900 text-base font-bold text-white">
                  {initial}
                </span>
                <div>
                  <CardTitle className="text-xl font-bold text-zinc-900">
                    {user.fullName}
                  </CardTitle>
                  <CardDescription className="text-sm text-zinc-500">
                    {user.email}
                  </CardDescription>
                </div>
              </div>
              <Badge variant="neutral" className="capitalize">
                {user.role || 'member'}
              </Badge>
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="profile-name" className="text-zinc-700">
                  Full Name
                </Label>
                <Input
                  id="profile-name"
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-10 border-zinc-300 focus-visible:border-zinc-900 focus-visible:ring-zinc-900/15"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile-password" className="text-zinc-700">
                  New Password (optional)
                </Label>
                <Input
                  id="profile-password"
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  className="h-10 border-zinc-300 focus-visible:border-zinc-900 focus-visible:ring-zinc-900/15"
                />
              </div>

              <Button
                type="submit"
                disabled={saving}
                className="h-10 w-full bg-zinc-900 text-sm font-semibold text-white hover:bg-zinc-800"
              >
                {saving ? 'Saving...' : 'Save Changes'}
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

            {saved && (
              <div
                role="status"
                className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
              >
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                <span>Profile updated in MongoDB.</span>
              </div>
            )}
          </CardContent>

          <CardFooter className="justify-between border-t border-zinc-100 pt-4">
            <span className="text-xs text-zinc-500">
              {user.createdAt
                ? `Joined ${new Date(user.createdAt).toLocaleDateString()}`
                : 'Active session'}
            </span>
            <Button
              type="button"
              variant="outline"
              onClick={handleLogout}
              className="gap-1.5 border-zinc-300 text-zinc-700 hover:bg-zinc-100"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              Logout
            </Button>
          </CardFooter>
        </Card>
      </div>
    </main>
  );
}
