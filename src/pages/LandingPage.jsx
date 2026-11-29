import { Link } from 'react-router-dom';
import { Activity, ArrowRight, ClipboardCheck, ShieldCheck } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';

const FEATURES = [
  {
    title: 'Live System Banner',
    description: 'Monitor runtime status, environment, and current time at a glance.',
    icon: Activity,
  },
  {
    title: 'Task Studio',
    description: 'Create and assign team tasks with React Hook Form and Zod validation.',
    icon: ClipboardCheck,
  },
  {
    title: 'Account Access',
    description: 'Clean login and registration flows built with reusable UI components.',
    icon: ShieldCheck,
  },
];

export default function LandingPage() {
  return (
    <div className="bg-zinc-50">
      <section className="border-b border-zinc-200 bg-white">
        <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-24">
          <h1 className="text-4xl font-bold tracking-tight text-zinc-900 sm:text-5xl">
            Simple task operations for modern teams.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base text-zinc-600">
            Track live system health, create validated tasks, and manage workspace access in one
            lightweight hub.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/dashboard"
              className={cn(
                buttonVariants({ size: 'lg' }),
                'h-11 gap-2 bg-zinc-900 px-6 text-sm font-semibold text-white hover:bg-zinc-800'
              )}
            >
              Open Dashboard
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              to="/tasks"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'lg' }),
                'h-11 border-zinc-300 px-6 text-sm font-semibold text-zinc-800 hover:bg-zinc-100'
              )}
            >
              Create Task
            </Link>
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-6 sm:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card key={feature.title} className="border-zinc-200 bg-white shadow-xs">
                <CardHeader>
                  <span className="mb-2 flex size-9 items-center justify-center rounded-lg bg-zinc-100 text-zinc-900">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <CardTitle className="text-base text-zinc-900">{feature.title}</CardTitle>
                  <CardDescription className="text-sm text-zinc-600">
                    {feature.description}
                  </CardDescription>
                </CardHeader>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
