import type { AttendanceZone } from '@/types/domain';
import { cn } from '@/utils/cn';
import { formatNumber, formatPercent } from '@/utils/format';

export const ZONE_DESCRIPTIONS: Record<Exclude<AttendanceZone, null>, string> = {
  aman: 'Memenuhi batas',
  mendekati: 'Mendekati batas',
  kurang: 'Di bawah batas',
};

const ZONE_BAR_CLASSES: Record<Exclude<AttendanceZone, null>, string> = {
  aman: 'bg-emerald-600 dark:bg-emerald-400',
  mendekati: 'bg-amber-500 dark:bg-amber-400',
  kurang: 'bg-red-600 dark:bg-red-400',
};

const ZONE_TEXT_CLASSES: Record<Exclude<AttendanceZone, null>, string> = {
  aman: 'text-emerald-700 dark:text-emerald-400',
  mendekati: 'text-amber-700 dark:text-amber-400',
  kurang: 'text-red-700 dark:text-red-400',
};

export interface PresenceMeterProps {
  percent: number | null | undefined;
  zone: AttendanceZone;
  threshold?: number;
  barClassName?: string;
  className?: string;
}

export function PresenceMeter({
  percent,
  zone,
  threshold,
  barClassName,
  className,
}: PresenceMeterProps) {
  if (percent === null || percent === undefined) {
    return <span className="text-xs text-ink-muted">Belum ada</span>;
  }

  const effectiveZone = zone ?? 'aman';
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <span
      title={ZONE_DESCRIPTIONS[effectiveZone]}
      className={cn('inline-flex items-center justify-end gap-2.5 tabular-nums', className)}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative block h-2 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800',
          barClassName,
        )}
      >
        <i
          style={{ width: `${clamped}%` }}
          className={cn('block h-full rounded-full transition-all duration-500', ZONE_BAR_CLASSES[effectiveZone])}
        />
        {threshold !== undefined && (
          <b
            style={{ left: `${Math.max(0, Math.min(100, threshold))}%` }}
            title={`Batas ${formatPercent(threshold)}`}
            className="absolute inset-y-0 w-0.5 bg-slate-900/60 dark:bg-white/70"
          />
        )}
      </span>
      <span className={cn('text-sm font-bold', ZONE_TEXT_CLASSES[effectiveZone])}>
        {formatPercent(percent)}
        <span className="sr-only">, {ZONE_DESCRIPTIONS[effectiveZone]}</span>
      </span>
    </span>
  );
}

export interface WeightPartItem {
  name: string;
  weight: number;
  rest?: boolean;
}

export function WeightDistributionBar({ parts }: { parts: readonly WeightPartItem[] }) {
  const ariaLabel = `Komposisi nilai. ${parts
    .map((part) => `${part.name} ${formatNumber(part.weight)}%`)
    .join(', ')}`;

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className="flex h-9 w-full gap-0.5 overflow-hidden rounded-lg"
    >
      {parts.map((part, idx) => (
        <span
          key={`${part.name}-${idx}`}
          title={`${part.name} ${formatNumber(part.weight)}%`}
          style={{ flexGrow: Math.max(part.weight, 0.1), flexBasis: 0 }}
          className={cn(
            'grid min-w-0 place-items-center truncate px-2 text-xs font-bold',
            part.rest
              ? 'border border-dashed border-line-strong bg-sunken text-ink-muted'
              : idx % 2 === 0
                ? 'bg-brand-soft text-brand-ink'
                : 'bg-emerald-200/80 text-emerald-950 dark:bg-emerald-800/70 dark:text-emerald-100',
          )}
        >
          {part.name} {formatNumber(part.weight)}%
        </span>
      ))}
    </div>
  );
}
