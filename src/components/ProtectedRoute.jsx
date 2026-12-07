import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';

export default function ProtectedRoute({ allowedRoles = null, children }) {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-5xl items-center justify-center px-6 py-12">
        <div className="rounded-lg border border-zinc-200 bg-white px-5 py-3 text-sm text-zinc-500">
          Verifying workspace session...
        </div>
      </main>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
    const userRole = user?.role || 'Employee';
    if (!allowedRoles.includes(userRole)) {
      return (
        <main className="mx-auto max-w-3xl px-6 py-16">
          <Card className="border-zinc-200 bg-white">
            <CardHeader>
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <CardTitle className="text-lg font-semibold text-zinc-900">
                Access Restricted
              </CardTitle>
              <CardDescription className="text-sm text-zinc-500">
                Your current role ({userRole}) does not have permission to view this page.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Button asChild variant="default">
                <Link to="/dashboard">Back to Dashboard</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/tasks">View My Tasks</Link>
              </Button>
            </CardContent>
          </Card>
        </main>
      );
    }
  }

  return children;
}
