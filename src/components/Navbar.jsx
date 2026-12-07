import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Menu, User, X } from 'lucide-react';
import AppLogo from '@/components/AppLogo';
import NotificationsBell from '@/components/NotificationsBell';
import { Button, buttonVariants } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';

const PUBLIC_NAV_ITEMS = [
  { label: 'Home', to: '/' },
  { label: 'Dashboard', to: '/dashboard' },
  { label: 'Tasks', to: '/tasks' },
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const navItems = isAuthenticated
    ? [
        ...PUBLIC_NAV_ITEMS,
        { label: 'Workspace', to: '/workspace' },
        ...(user?.role === 'Admin' ? [{ label: 'Users', to: '/users' }] : []),
      ]
    : PUBLIC_NAV_ITEMS;

  const handleLogout = async () => {
    setMobileOpen(false);
    await logout();
    navigate('/login');
  };

  const userInitial = user?.fullName?.[0]?.toUpperCase() || 'U';
  const avatarUrl = user?.profileImage?.secure_url;

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <AppLogo className="size-9" />
          <span className="text-base font-semibold tracking-tight text-zinc-900">
            PulseWorks-AI
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-zinc-100 text-zinc-900'
                    : 'text-zinc-600 hover:text-zinc-900'
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {isAuthenticated ? (
            <>
              <NotificationsBell />
              <NavLink
                to="/profile"
                className={({ isActive }) =>
                  cn(
                    'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'border-zinc-900 bg-zinc-100 text-zinc-900'
                      : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400'
                  )
                }
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={user.fullName}
                    className="size-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex size-6 items-center justify-center rounded-full bg-zinc-900 text-xs font-semibold text-white">
                    {userInitial}
                  </span>
                )}
                <span className="max-w-36 truncate">{user.fullName}</span>
                {user.role && (
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600">
                    {user.role}
                  </span>
                )}
              </NavLink>
              <Button
                type="button"
                variant="outline"
                onClick={handleLogout}
                className="h-9 gap-1.5 border-zinc-300 text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                Logout
              </Button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className={cn(
                  buttonVariants({ variant: 'ghost', size: 'default' }),
                  'text-zinc-700 hover:bg-zinc-100'
                )}
              >
                Login
              </Link>
              <Link
                to="/register"
                className={cn(
                  buttonVariants({ size: 'default' }),
                  'bg-zinc-900 text-white hover:bg-zinc-800'
                )}
              >
                Register
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          {isAuthenticated && <NotificationsBell />}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex size-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100"
          >
            {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-zinc-200 bg-white px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'rounded-lg px-3 py-2 text-sm font-medium',
                    isActive ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-600'
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {isAuthenticated ? (
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-zinc-100 pt-3">
              <Link
                to="/profile"
                onClick={() => setMobileOpen(false)}
                className={cn(
                  buttonVariants({ variant: 'outline' }),
                  'w-full gap-1.5 border-zinc-300'
                )}
              >
                <User className="size-3.5" />
                Profile
              </Link>
              <Button
                type="button"
                onClick={handleLogout}
                className="w-full gap-1.5 bg-zinc-900 text-white hover:bg-zinc-800"
              >
                <LogOut className="size-3.5" />
                Logout
              </Button>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-zinc-100 pt-3">
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className={cn(buttonVariants({ variant: 'outline' }), 'w-full border-zinc-300')}
              >
                Login
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileOpen(false)}
                className={cn(buttonVariants(), 'w-full bg-zinc-900 text-white hover:bg-zinc-800')}
              >
                Register
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
