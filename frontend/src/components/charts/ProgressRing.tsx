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
      ? 'stroke-red-300'
      : zone === 'mendekati'
        ? 'stroke-amber-300'
        : 'stroke-lime-300';

  return (
    <Link
      to={href}
      aria-label={`${caption} ${centerLabel}, ${detail}`}
      className="flex min-w-[152px] flex-1 flex-col items-center gap-2 rounded-2xl border border-white/15 bg-slate-950/30 p-3.5 text-center text-white transition hover:bg-slate-950/45 sm:min-w-[172px]"
    >
      <svg viewBox="0 0 120 120" aria-hidden="true" className="h-28 w-28">
        <circle
          cx={60}
          cy={60}
          r={50}
          pathLength={100}
          className="fill-none stroke-white/20"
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
          className="fill-white font-display text-[22px] font-bold tracking-tight"
        >
          {centerLabel}
        </text>
      </svg>
      <div className="space-y-0.5">
        <span className="block text-xs font-semibold text-white">{caption}</span>
        <small className="block text-[11px] text-emerald-100/85">{detail}</small>
      </div>
    </Link>
  );
}
