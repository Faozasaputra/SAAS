import { Link } from 'react-router-dom';
import { AttendanceTrendChart } from '@/components/charts/AttendanceTrendChart';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/States';
import type { DashboardCommon, DashboardScheduleMeeting, WorkerStatus } from '@/types/domain';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/format';

export function SectionLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="text-xs font-semibold text-brand hover:underline">
      {label}
    </Link>
  );
}

export function OpenAlertsCard({
  alerts,
  title = 'Alert terbuka',
}: {
  alerts: DashboardCommon['alerts'];
  title?: string;
}) {
  const { counts, latest } = alerts;

  return (
    <Card padded accent={counts.critical > 0 ? 'rose' : 'amber'} className="flex flex-col">
      <CardHeader
        title={title}
        action={<SectionLink to="/alert" label="Buka semua alert" />}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <Badge variant="danger">{counts.critical} kritis</Badge>
        <Badge variant="warning">{counts.warning} peringatan</Badge>
        <Badge variant="info">{counts.information} informasi</Badge>
      </div>

      {latest.length > 0 ? (
        <ul className="divide-y divide-line">
          {latest.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <Link
                  to={`/alert?id=${item.id}`}
                  className="block font-semibold text-ink hover:text-brand hover:underline"
                >
                  {item.title}
                </Link>
                <span className="mt-0.5 block text-xs text-ink-muted">
                  {formatDateTime(item.at)}
                </span>
              </div>
              <StatusBadge status={item.priority} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title="Tidak ada alert terbuka"
          description="Sistem akan memberi tahu bila ada kondisi yang perlu ditangani."
          className="py-6"
        />
      )}
    </Card>
  );
}

export function AttendanceTrendCard({
  trend,
  threshold,
}: {
  trend: DashboardCommon['attendance']['trend'];
  threshold: number;
}) {
  return (
    <Card padded accent="teal">
      <CardHeader title="Kehadiran per pertemuan" />
      {trend.length > 0 ? (
        <AttendanceTrendChart data={trend} threshold={threshold} />
      ) : (
        <EmptyState
          title="Belum ada presensi"
          description="Grafik muncul setelah presensi pertama disimpan."
          className="py-8"
        />
      )}
    </Card>
  );
}

export function ScheduleAgendaCard({
  title,
  rows,
  emptyTitle = 'Tidak ada pertemuan terjadwal',
  emptyDescription,
}: {
  title: string;
  rows: readonly DashboardScheduleMeeting[];
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  return (
    <Card padded accent="sapphire">
      <CardHeader title={title} />
      {rows.length > 0 ? (
        <ul className="divide-y divide-line">
          {rows.map((row) => {
            const dateObj = new Date(`${row.date}T00:00:00`);
            const weekday = dateObj.toLocaleDateString('id-ID', { weekday: 'short' });
            const dayNum = dateObj.getDate();
            const month = dateObj.toLocaleDateString('id-ID', { month: 'short' });

            return (
              <li key={row.id} className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0">
                <time
                  dateTime={row.date}
                  className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-brand-soft px-2 py-1.5 text-[11px] font-semibold leading-tight text-brand-ink"
                >
                  <span>{weekday}</span>
                  <strong className="font-display text-lg font-bold tabular-nums">{dayNum}</strong>
                  <span>{month}</span>
                </time>
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/kelas/${row.class_id}#pertemuan`}
                    className="block truncate font-semibold text-ink hover:text-brand hover:underline"
                  >
                    {row.class_label}
                  </Link>
                  <span className="mt-0.5 block text-xs text-ink-muted">
                    {[
                      `Pertemuan ${row.number}`,
                      row.topic,
                      row.schedule,
                      row.room,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title={emptyTitle} description={emptyDescription} className="py-6" />
      )}
    </Card>
  );
}

export function WorkerStatusBanner({
  worker,
  className,
}: {
  worker: WorkerStatus;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs',
        worker.online
          ? 'border-emerald-500/25 bg-success-soft text-success-ink'
          : 'border-amber-500/30 bg-warning-soft text-warning-ink',
        className,
      )}
    >
      <StatusBadge
        status={worker.online ? 'success' : 'warning'}
        label={worker.online ? 'Worker aktif' : 'Worker mati'}
      />
      <span>
        {worker.online
          ? `Berjalan di ${worker.host ?? 'server'} sejak ${formatDateTime(worker.started_at)}`
          : worker.last_beat_at
            ? `Terakhir aktif ${formatDateTime(worker.last_beat_at)}. Jadwal otomatis tidak berjalan.`
            : 'Belum pernah dijalankan. Jadwal otomatis tidak berjalan.'}
      </span>
    </div>
  );
}
