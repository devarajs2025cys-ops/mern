import { Link } from 'react-router-dom';
import AppLogo from '@/components/AppLogo';
import { useAuth } from '@/hooks/useAuth';

export default function Footer() {
  const { isAuthenticated } = useAuth();

  return (
    <footer className="border-t border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-zinc-500 sm:flex-row sm:px-6">
        <div className="flex items-center gap-2">
          <AppLogo className="size-6" />
          <span className="font-medium text-zinc-900">PulseWorks-AI</span>
        </div>

        <nav className="flex items-center gap-5" aria-label="Footer navigation">
          <Link to="/" className="hover:text-zinc-900">
            Home
          </Link>
          <Link to="/dashboard" className="hover:text-zinc-900">
            Dashboard
          </Link>
          <Link to="/tasks" className="hover:text-zinc-900">
            Tasks
          </Link>
          {isAuthenticated ? (
            <Link to="/profile" className="hover:text-zinc-900">
              Profile
            </Link>
          ) : (
            <>
              <Link to="/login" className="hover:text-zinc-900">
                Login
              </Link>
              <Link to="/register" className="hover:text-zinc-900">
                Register
              </Link>
            </>
          )}
        </nav>
      </div>
    </footer>
  );
}
