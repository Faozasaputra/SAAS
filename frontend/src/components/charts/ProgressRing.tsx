import { Link } from 'react-router-dom';
import type { AttendanceZone } from '@/types/domain';
import { cn } from '@/utils/cn';

export interface ProgressRingProps {
  percent: number | null;
  centerLabel: string;
  caption: string;
  detail: string;
  href: string;
  zone?: AttendanceZone;
}

export function ProgressRing({
  percent,
  centerLabel,
  caption,
  detail,
  href,
  zone,
}: ProgressRingProps) {
  const clamped = percent === null ? 0 : Math.max(0, Math.min(100, percent));
  const strokeColor =
    zone === 'kurang'
      ? 'stroke-red-600 dark:stroke-red-400'
      : zone === 'mendekati'
        ? 'stroke-amber-500 dark:stroke-amber-300'
        : 'stroke-brand';

  return (
    <Link
      to={href}
      aria-label={`${caption} ${centerLabel}, ${detail}`}
      className="hero-glass-panel group flex min-w-[144px] flex-1 flex-col items-center gap-2 rounded-2xl border p-4 text-center shadow-xs backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/45 hover:shadow-card sm:min-w-[168px]"
    >
      <svg viewBox="0 0 120 120" aria-hidden="true" className="h-24 w-24 sm:h-28 sm:w-28">
        <circle
          cx={60}
          cy={60}
          r={50}
          pathLength={100}
          className="fill-none stroke-slate-300/70 dark:stroke-white/15"
          strokeWidth={10}
        />
        {percent !== null && percent > 0 && (
          <circle
            cx={60}
            cy={60}
            r={50}
            pathLength={100}
            strokeDasharray={100}
            strokeDashoffset={100 - clamped}
            strokeLinecap="round"
            strokeWidth={10}
            className={cn(
              'origin-center -rotate-90 fill-none transition-[stroke-dashoffset] duration-700',
              strokeColor,
            )}
          />
        )}
        <text
          x={60}
          y={67}
          textAnchor="middle"
          className="fill-current font-display text-[22px] font-extrabold tracking-tight text-ink"
        >
          {centerLabel}
        </text>
      </svg>
      <div className="space-y-0.5">
        <span className="block text-xs font-bold text-ink group-hover:text-brand">{caption}</span>
        <small className="block text-xs text-ink-muted">{detail}</small>
      </div>
    </Link>
  );
}
