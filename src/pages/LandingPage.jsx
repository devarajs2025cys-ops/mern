import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Layers,
  ListChecks,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Zap,
} from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';

const FEATURES = [
  {
    title: 'Dynamic System Telemetry',
    description:
      'Monitor live environment health, operational status transitions, and synchronized clocks from a persistent banner.',
    icon: Activity,
  },
  {
    title: 'Validated Task Workflows',
    description:
      'Create and assign engineering tasks with React Hook Form and strict Zod schema validation before dispatching updates.',
    icon: ClipboardCheck,
  },
  {
    title: 'AI Priority Routing',
    description:
      'Automatically categorize Low, Medium, and High priority deliverables across engineering and design leads.',
    icon: Bot,
  },
  {
    title: 'Live Task Queue Tracking',
    description:
      'Track pending, in-progress, and completed deliverables with assignee details and target deadlines in real time.',
    icon: ListChecks,
  },
  {
    title: 'Enterprise Access Flows',
    description:
      'Consistent, responsive authentication screens for onboarding new teammates and recovering credentials effortlessly.',
    icon: ShieldCheck,
  },
  {
    title: 'Modular Component Design',
    description:
      'Built cleanly with Tailwind CSS and shadcn/ui primitives so every screen adapts smoothly from mobile to widescreen.',
    icon: Layers,
  },
];

export default function LandingPage() {
  return (
    <div className="bg-slate-50">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-40 -z-0 flex justify-center overflow-hidden blur-3xl"
        >
          <div className="h-72 w-[46rem] rounded-full bg-gradient-to-tr from-indigo-200/70 via-sky-100 to-violet-200/70 opacity-70" />
        </div>

        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 sm:px-6 md:py-20 lg:grid-cols-12 lg:px-8 lg:py-24">
          <div className="lg:col-span-7">
            <Badge variant="indigo" className="gap-1.5 px-3 py-1 text-xs">
              <Sparkles className="size-3.5" aria-hidden="true" />
              AI-Powered Operations Workspace
            </Badge>

            <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
              Orchestrate team tasks and live system pulse in one hub.
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              PulseWorks-AI unifies real-time system health telemetry, validated task creation,
              and streamlined workspace access into a fast, responsive React experience.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/register"
                className={cn(
                  buttonVariants({ size: 'lg' }),
                  'h-11 gap-2 rounded-lg bg-indigo-600 px-6 text-sm font-semibold text-white hover:bg-indigo-700'
                )}
              >
                Get Started
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>

              <Link
                to="/tasks"
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'lg' }),
                  'h-11 rounded-lg border-slate-300 px-6 text-sm font-semibold text-slate-800 hover:bg-slate-100'
                )}
              >
                Create New Task
              </Link>

              <Link
                to="/login"
                className={cn(
                  buttonVariants({ variant: 'ghost', size: 'lg' }),
                  'h-11 rounded-lg px-5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50'
                )}
              >
                Sign In
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
                Zod-validated task forms
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Zap className="size-4 text-indigo-600" aria-hidden="true" />
                Real-time System Banner
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-violet-600" aria-hidden="true" />
                Modern auth UI
              </span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <Card className="border-slate-200/90 bg-white shadow-xl shadow-slate-200/60">
              <CardHeader className="border-b border-slate-100 pb-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base text-slate-900">
                    Workspace Snapshot
                  </CardTitle>
                  <Badge variant="success">Live</Badge>
                </div>
                <CardDescription>
                  Quick overview across PulseWorks-AI modules
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>ACTIVE SPRINT TASKS</span>
                    <span className="text-indigo-600">94% On Track</span>
                  </div>
                  <p className="mt-1.5 text-2xl font-bold text-slate-900">24 Tasks</p>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full w-4/5 rounded-full bg-indigo-600" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Link
                    to="/tasks"
                    className="rounded-xl border border-slate-200 p-3.5 transition hover:border-indigo-300 hover:bg-indigo-50/40"
                  >
                    <ClipboardCheck className="size-5 text-indigo-600" />
                    <p className="mt-2 text-sm font-semibold text-slate-900">Task Studio</p>
                    <p className="mt-0.5 text-xs text-slate-500">RHF + Zod Form</p>
                  </Link>
                  <Link
                    to="/register"
                    className="rounded-xl border border-slate-200 p-3.5 transition hover:border-emerald-300 hover:bg-emerald-50/40"
                  >
                    <UserPlus className="size-5 text-emerald-600" />
                    <p className="mt-2 text-sm font-semibold text-slate-900">Team Access</p>
                    <p className="mt-0.5 text-xs text-slate-500">Sign Up &amp; Login</p>
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="outline" className="border-indigo-200 bg-white text-indigo-700">
            Platform Capabilities
          </Badge>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Everything your team needs to ship with clarity
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Every workflow inside PulseWorks-AI is built with reusable shadcn/ui components and
            responsive Tailwind CSS layouts.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card
                key={feature.title}
                className="border-slate-200 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
              >
                <CardHeader>
                  <span className="mb-2 flex size-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <CardTitle className="text-lg text-slate-900">{feature.title}</CardTitle>
                  <CardDescription className="leading-relaxed text-slate-600">
                    {feature.description}
                  </CardDescription>
                </CardHeader>
              </Card>
            );
          })}
        </div>

        {/* Bottom CTA Band */}
        <div className="mt-14 flex flex-col items-start justify-between gap-6 rounded-2xl border border-indigo-200/80 bg-indigo-600 px-6 py-8 text-white shadow-lg sm:flex-row sm:items-center sm:px-10">
          <div>
            <h3 className="text-xl font-bold sm:text-2xl">
              Ready to launch your next sprint workflow?
            </h3>
            <p className="mt-1 text-sm text-indigo-100">
              Create your PulseWorks-AI account or jump directly into the Task Studio.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/register"
              className={cn(
                buttonVariants({ size: 'lg' }),
                'h-10 bg-white px-5 font-semibold text-indigo-700 hover:bg-indigo-50'
              )}
            >
              Create Account
            </Link>
            <Link
              to="/login"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'lg' }),
                'h-10 border-indigo-300 bg-transparent px-5 font-semibold text-white hover:bg-indigo-700 hover:text-white'
              )}
            >
              Login
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
