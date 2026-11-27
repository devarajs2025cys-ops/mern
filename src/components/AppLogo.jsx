import { cn } from '@/lib/utils';

/**
 * PulseWorks-AI rounded-square checklist logo.
 */
export default function AppLogo({ className }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={cn('size-10 shrink-0 drop-shadow-xs', className)}
    >
      <rect
        x="4"
        y="4"
        width="112"
        height="112"
        rx="28"
        fill="#FFFFFF"
        stroke="#E2E8F0"
        strokeWidth="3"
      />
      <path
        d="M27 38.5L33.5 45L45.5 31.5"
        stroke="#249CEB"
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="56" y="34" width="38" height="9" rx="4.5" fill="#12BD88" />

      <path
        d="M27 61.5L33.5 68L45.5 54.5"
        stroke="#EA5FA8"
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="56" y="57" width="38" height="9" rx="4.5" fill="#F7B500" />

      <path
        d="M27 84.5L33.5 91L45.5 77.5"
        stroke="#27386A"
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="56" y="80" width="38" height="9" rx="4.5" fill="#96B5F2" />
    </svg>
  );
}
