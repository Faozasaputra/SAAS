import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ZONE_DESCRIPTIONS } from '@/components/ui/Meters';
import type { AttendanceZone, DashboardClassAttendance } from '@/types/domain';
import { cn } from '@/utils/cn';
import { formatPercent } from '@/utils/format';

const ZONE_FILL: Record<Exclude<AttendanceZone, null>, string> = {
  aman: 'bg-emerald-400',
  mendekati: 'bg-amber-400',
  kurang: 'bg-red-400',
};

const ZONE_TEXT: Record<Exclude<AttendanceZone, null>, string> = {
  aman: 'text-emerald-300',
  mendekati: 'text-amber-300',
  kurang: 'text-red-300',
};

export interface FlatAttendanceBars2DProps {
  classes: readonly DashboardClassAttendance[];
  threshold: number;
  maxCollapsed?: number;
}

/**
 * Visualisasi 2D kehadiran per kelas pada Hero Dashboard Administrator.
 * Digunakan sebagai tampilan bawaan Fase 6, mode >12 kelas, serta fallback WebGL pada Fase 8.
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
      <div className="flex h-full min-h-[190px] flex-col items-center justify-center rounded-2xl border border-white/15 bg-slate-950/35 p-5 text-center">
        <p className="text-sm font-medium text-slate-200">
          Grafik muncul setelah presensi pertama disimpan.
        </p>
        <p className="mt-1 text-xs text-slate-400">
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
      className="flex h-full flex-col justify-between rounded-2xl border border-white/15 bg-slate-950/35 p-4 backdrop-blur-sm sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2 text-xs text-slate-300">
        <span className="font-semibold text-white">Kehadiran per kelas</span>
        <span className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 font-medium text-amber-200">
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
              className="group block rounded-lg px-2 py-1.5 transition hover:bg-white/10"
            >
              <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-slate-100 group-hover:text-white">
                  {item.label}
                </span>
                <span className="flex shrink-0 items-center gap-2 tabular-nums">
                  {item.risk > 0 && (
                    <span className="text-[11px] text-amber-200/90">{item.risk} berisiko</span>
                  )}
                  <strong className={cn('font-bold', ZONE_TEXT[zone])}>
                    {formatPercent(item.percent)}
                  </strong>
                </span>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  style={{ width: `${clamped}%` }}
                  className={cn('h-full rounded-full transition-all duration-500', ZONE_FILL[zone])}
                />
                <span
                  aria-hidden="true"
                  style={{ left: `${clampedThreshold}%` }}
                  className="absolute inset-y-0 w-0.5 bg-white/80"
                />
              </div>
            </Link>
          );
        })}
      </div>

      {hasMore && (
        <div className="mt-3 border-t border-white/10 pt-2.5 text-right">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="text-xs font-semibold text-emerald-300 hover:text-emerald-200 hover:underline"
          >
            {expanded ? 'Ringkas daftar' : `Tampilkan semua (${measured.length} kelas)`}
          </button>
        </div>
      )}
    </div>
  );
}
