import { Link } from 'react-router-dom';
import { Activity } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-md bg-indigo-600 text-white">
            <Activity className="size-3.5" aria-hidden="true" />
          </span>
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
          <Link to="/feed" className="hover:text-slate-900">
            Team Feed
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
