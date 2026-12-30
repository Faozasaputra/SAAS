import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ZONE_DESCRIPTIONS } from '@/components/ui/Meters';
import type { AttendanceZone, DashboardClassAttendance } from '@/types/domain';
import { cn } from '@/utils/cn';
import { formatPercent } from '@/utils/format';

const ZONE_FILL: Record<Exclude<AttendanceZone, null>, string> = {
  aman: 'bg-emerald-600 dark:bg-emerald-400',
  mendekati: 'bg-amber-500 dark:bg-amber-400',
  kurang: 'bg-red-600 dark:bg-red-400',
};

const ZONE_TEXT: Record<Exclude<AttendanceZone, null>, string> = {
  aman: 'text-success-ink',
  mendekati: 'text-warning-ink',
  kurang: 'text-danger-ink',
};

export interface FlatAttendanceBars2DProps {
  classes: readonly DashboardClassAttendance[];
  threshold: number;
  maxCollapsed?: number;
}

/**
 * Visualisasi 2D kehadiran per kelas pada Hero Dashboard Administrator.
 * Menyesuaikan kontras permukaan terang maupun gelap secara otomatis.
 */
export function FlatAttendanceBars2D({
  classes,
  threshold,
  maxCollapsed = 8,
}: FlatAttendanceBars2DProps) {
  const [expanded, setExpanded] = useState(false);
  const measured = classes.filter(
    (item): item is DashboardClassAttendance & { percent: number } => item.percent !== null,
  );

  if (measured.length === 0) {
    return (
      <div className="hero-glass-panel flex h-full min-h-[190px] flex-col items-center justify-center rounded-2xl border p-5 text-center backdrop-blur-md">
        <p className="text-sm font-semibold text-ink">
          Grafik muncul setelah presensi pertama disimpan.
        </p>
        <p className="mt-1 text-xs text-ink-muted">
          Batas minimum kehadiran saat ini {formatPercent(threshold)}.
        </p>
      </div>
    );
  }

  const visibleRows = expanded ? measured : measured.slice(0, maxCollapsed);
  const hasMore = measured.length > maxCollapsed;
  const clampedThreshold = Math.max(0, Math.min(100, threshold));

  return (
    <div
      role="region"
      aria-label={`Kehadiran per kelas. Batas ${formatPercent(threshold)}.`}
      className="hero-glass-panel flex h-full flex-col justify-between rounded-2xl border p-4 backdrop-blur-md sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2 text-xs">
        <span className="font-bold text-ink">Kehadiran per kelas</span>
        <span className="rounded-full border border-warning/30 bg-warning-soft px-2.5 py-0.5 font-semibold text-warning-ink">
          Batas {formatPercent(threshold)}
        </span>
      </div>

      <div className="space-y-2.5">
        {visibleRows.map((item) => {
          const zone = item.zone ?? 'aman';
          const clamped = Math.max(0, Math.min(100, item.percent));

          return (
            <Link
              key={item.id}
              to={`/kelas/${item.id}#kehadiran`}
              title={`${item.label} — Kehadiran ${formatPercent(item.percent)} (${ZONE_DESCRIPTIONS[zone]}). ${item.risk} peserta di bawah batas.`}
              className="group block rounded-xl px-2.5 py-1.5 transition hover:bg-sunken/80 dark:hover:bg-white/10"
            >
              <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-semibold text-ink group-hover:text-brand">
                  {item.label}
                </span>
                <span className="flex shrink-0 items-center gap-2 tabular-nums">
                  {item.risk > 0 && (
                    <span className="rounded-md bg-warning-soft px-1.5 py-0.5 text-xs font-semibold text-warning-ink">
                      {item.risk} berisiko
                    </span>
                  )}
                  <strong className={cn('font-bold', ZONE_TEXT[zone])}>
                    {formatPercent(item.percent)}
                  </strong>
                </span>
              </div>
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-sunken dark:bg-white/15">
                <div
                  style={{ width: `${clamped}%` }}
                  className={cn('h-full rounded-full transition-all duration-500', ZONE_FILL[zone])}
                />
                <span
                  aria-hidden="true"
                  style={{ left: `${clampedThreshold}%` }}
                  className="absolute inset-y-0 w-0.5 bg-slate-900/70 dark:bg-white/85"
                />
              </div>
            </Link>
          );
        })}
      </div>

      {hasMore && (
        <div className="mt-3 border-t border-line pt-2.5 text-right">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="text-xs font-semibold text-brand hover:underline"
          >
            {expanded ? 'Ringkas daftar' : `Tampilkan semua (${measured.length} kelas)`}
          </button>
        </div>
      )}
    </div>
  );
}
