import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Server, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';

const STATUS_CONFIG = {
  operational: {
    label: 'Operational',
    message: 'All AI workflow pipelines and telemetry nodes are running normally.',
    wrapper: 'border-emerald-200/80 bg-emerald-50/90 text-emerald-950',
    pill: 'bg-emerald-600 text-white',
    dot: 'bg-emerald-500',
    icon: CheckCircle2,
  },
  degraded: {
    label: 'Degraded',
    message: 'Elevated inference latency detected — automatic failover routing active.',
    wrapper: 'border-amber-200/80 bg-amber-50/90 text-amber-950',
    pill: 'bg-amber-600 text-white',
    dot: 'bg-amber-500',
    icon: AlertTriangle,
  },
  maintenance: {
    label: 'Maintenance',
    message: 'Scheduled workspace sync maintenance in progress — read-only safeguard active.',
    wrapper: 'border-slate-300 bg-slate-100 text-slate-900',
    pill: 'bg-indigo-600 text-white',
    dot: 'bg-indigo-500',
    icon: Wrench,
  },
};

/**
 * Reusable dynamic System Banner displaying PulseWorks-AI runtime status,
 * environment, conditional status messaging, and live clock.
 */
export default function SystemBanner({
  appName = 'PulseWorks-AI',
  environment = import.meta.env.MODE === 'production' ? 'Production' : 'Development',
  initialStatus = 'operational',
  allowStatusToggle = true,
  className,
}) {
  const [systemStatus, setSystemStatus] = useState(
    STATUS_CONFIG[initialStatus] ? initialStatus : 'operational'
  );
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const currentConfig = STATUS_CONFIG[systemStatus] || STATUS_CONFIG.operational;
  const StatusIcon = currentConfig.icon;

  const formattedDateTime = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(now);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'border-b px-4 py-2 text-xs transition-colors sm:px-6 lg:px-8',
        currentConfig.wrapper,
        className
      )}
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold',
              currentConfig.pill
            )}
          >
            <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
            {currentConfig.label}
          </span>

          <span className="font-semibold tracking-tight">{appName}</span>

          <span className="inline-flex items-center gap-1 rounded-md border border-current/15 bg-white/70 px-2 py-0.5 font-medium text-slate-700">
            <Server className="h-3 w-3 text-indigo-600" aria-hidden="true" />
            Env: {environment}
          </span>

          <span className="text-slate-700">
            {systemStatus === 'operational' && currentConfig.message}
            {systemStatus === 'degraded' && currentConfig.message}
            {systemStatus === 'maintenance' && currentConfig.message}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-slate-700">
            <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            {formattedDateTime}
          </span>

          {allowStatusToggle && (
            <div
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white/85 p-0.5"
              aria-label="System status switcher"
            >
              {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSystemStatus(key)}
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[11px] font-medium transition',
                    systemStatus === key
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  {cfg.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
