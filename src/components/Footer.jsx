import { Link } from 'react-router-dom';
import AppLogo from '@/components/AppLogo';

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <AppLogo className="size-7" />
          <span className="font-semibold text-slate-900">PulseWorks-AI</span>
          <span>&bull;</span>
          <span>React + Tailwind CSS + shadcn/ui</span>
        </div>

        <nav className="flex flex-wrap items-center gap-5" aria-label="Footer navigation">
          <Link to="/" className="hover:text-slate-900">
            Home
          </Link>
          <Link to="/tasks" className="hover:text-slate-900">
            Create Task
          </Link>
          <Link to="/login" className="hover:text-slate-900">
            Login
          </Link>
          <Link to="/register" className="hover:text-slate-900">
            Register
          </Link>
        </nav>
      </div>
    </footer>
  );
}
