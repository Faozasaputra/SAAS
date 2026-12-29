import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  GraduationCap,
  Mail,
  School,
  UserCheck,
} from 'lucide-react';
import { Suspense, lazy, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ClassComparisonBarChart } from '@/components/charts/ClassComparisonBarChart';
import { GradeDistributionChart } from '@/components/charts/GradeDistributionChart';
import { useWebGLSupport } from '@/components/three/hooks/useWebGLSupport';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card, CardHeader, StatCard } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/States';
import type { AdminDashboardData } from '@/types/domain';
import { firstNameGreeting } from '@/utils/due';
import { formatDateTime, formatNumber, formatPercent } from '@/utils/format';
import {
  AttendanceTrendCard,
  OpenAlertsCard,
  SectionLink,
  WorkerStatusBanner,
} from './DashboardShared';
import { FlatAttendanceBars2D } from './FlatAttendanceBars2D';

const LazyAdminAttendanceScene = lazy(
  () => import('@/components/three/scenes/AdminAttendanceScene'),
);

export interface AdminDashboardProps {
  data: AdminDashboardData;
  userFullName?: string | null;
  /**
   * Slot opsional untuk visualisasi 3D kehadiran per kelas (diisi pada Fase 8).
   * Bila tidak diberikan atau WebGL tidak tersedia, otomatis menampilkan FlatAttendanceBars2D.
   */
  threeSlot?: ReactNode;
}

export function AdminDashboard({ data, userFullName, threeSlot }: AdminDashboardProps) {
  const { counts, email, grades, alerts, attendance, threshold, automation, activities } = data;
  const webglSupported = useWebGLSupport();
  const hasMeasuredClasses = attendance.classes.some((c) => c.percent !== null);
  const openAlerts = alerts.counts.critical + alerts.counts.warning + alerts.counts.information;
  const queuedEmails = (email.pending ?? 0) + (email.retrying ?? 0);
  const failedEmails = email.failed ?? 0;

  const fallback2D = (
    <FlatAttendanceBars2D classes={attendance.classes} threshold={threshold} />
  );

  const heroVisualization =
    threeSlot !== undefined ? (
      threeSlot
    ) : webglSupported && hasMeasuredClasses ? (
      <Suspense fallback={fallback2D}>
        <LazyAdminAttendanceScene
          classes={attendance.classes}
          threshold={threshold}
          automation={automation}
          alerts={alerts}
        />
      </Suspense>
    ) : (
      fallback2D
    );

  return (
    <div className="space-y-6">
      {/* Hero Administrator */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 p-6 text-white shadow-card sm:p-7">
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          <div className="flex min-w-0 flex-col justify-between space-y-5 lg:col-span-5">
            <div className="space-y-2">
              <span className="inline-flex items-center rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200">
                {data.semester ?? 'Belum ada semester aktif'}
              </span>
              <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                {firstNameGreeting(userFullName)}
              </h1>
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline gap-3">
                <strong className="font-display text-4xl font-extrabold tracking-tight text-emerald-300 tabular-nums sm:text-5xl">
                  {formatPercent(attendance.average)}
                </strong>
                <span className="text-sm text-slate-300">rata-rata kehadiran semua kelas</span>
              </div>
              <p className="text-sm leading-relaxed text-slate-300">
                {attendance.at_risk > 0
                  ? `${attendance.at_risk} peserta kelas berada di bawah batas ${formatPercent(threshold)}.`
                  : `Semua peserta kelas memenuhi batas ${formatPercent(threshold)}.`}
              </p>
            </div>

            <div>
              <Link
                to="/presensi"
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-500"
              >
                Lihat presensi
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-7">{heroVisualization}</div>
        </div>
      </section>

      {/* Ringkasan Statistik Sistem */}
      <section aria-label="Ringkasan statistik sistem" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <StatCard
          label="Mahasiswa aktif"
          value={formatNumber(counts.students)}
          href="/mahasiswa"
          icon={<GraduationCap className="h-4 w-4" />}
        />
        <StatCard
          label="Dosen aktif"
          value={formatNumber(counts.lecturers)}
          href="/dosen"
          icon={<UserCheck className="h-4 w-4" />}
        />
        <StatCard
          label="Mata kuliah"
          value={formatNumber(counts.courses)}
          href="/mata-kuliah"
          icon={<BookOpen className="h-4 w-4" />}
        />
        <StatCard
          label="Kelas semester ini"
          value={formatNumber(counts.classes)}
          href="/kelas"
          icon={<School className="h-4 w-4" />}
        />
        <StatCard
          label="Rata-rata nilai akhir"
          value={formatNumber(grades.average)}
          href="/nilai"
          icon={<Award className="h-4 w-4" />}
        />
        <StatCard
          label="Alert terbuka"
          value={formatNumber(openAlerts)}
          href="/alert"
          attention={alerts.counts.critical > 0}
          hint={alerts.counts.critical > 0 ? `${alerts.counts.critical} kritis` : undefined}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <StatCard
          label="Email dalam antrean"
          value={formatNumber(queuedEmails)}
          href="/notifikasi#email"
          attention={failedEmails > 0}
          hint={failedEmails > 0 ? `${failedEmails} pengiriman gagal` : undefined}
          icon={<Mail className="h-4 w-4" />}
        />
      </section>

      {/* Kolom Analitik & Pemantauan Operasional */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <Card padded>
            <CardHeader
              title="Perbandingan nilai antar kelas"
              action={<SectionLink to="/nilai" label="Lihat nilai" />}
            />
            {grades.classes.length > 0 ? (
              <ClassComparisonBarChart
                rows={grades.classes.map((row) => ({
                  id: row.id,
                  label: row.label,
                  value: row.average,
                }))}
                metricName="Rata-rata nilai akhir"
              />
            ) : (
              <EmptyState
                title="Belum ada nilai akhir"
                description="Nilai akhir muncul setelah semua komponen lengkap."
                className="py-8"
              />
            )}
          </Card>

          <Card padded>
            <CardHeader title="Sebaran nilai huruf" />
            {grades.total > 0 ? (
              <div className="space-y-3">
                <GradeDistributionChart letters={grades.letters} />
                <p className="text-xs text-ink-muted">
                  {grades.passed} dari {grades.total} nilai akhir memenuhi syarat lulus.
                </p>
              </div>
            ) : (
              <EmptyState
                title="Belum ada nilai akhir"
                description="Nilai akhir muncul setelah semua komponen lengkap."
                className="py-8"
              />
            )}
          </Card>

          <AttendanceTrendCard trend={attendance.trend} threshold={threshold} />
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-5">
          <OpenAlertsCard alerts={alerts} />

          <Card padded>
            <CardHeader
              title="Scheduler dan worker"
              action={<SectionLink to="/otomatisasi" label="Atur jadwal" />}
            />

            <WorkerStatusBanner worker={automation.worker} />

            <p className="mt-3 text-xs text-ink-muted">
              Hari ini {automation.today.success ?? 0} eksekusi berhasil,{' '}
              {automation.today.failed ?? 0} gagal.
            </p>

            {automation.jobs.length > 0 ? (
              <ul className="mt-4 divide-y divide-line">
                {automation.jobs.map((job) => (
                  <li
                    key={job.name}
                    className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">
                        {job.name}
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-muted">
                        {job.last ? `Terakhir ${formatDateTime(job.last)}` : 'Belum pernah berjalan'}
                      </span>
                    </div>
                    {job.enabled ? (
                      job.status ? (
                        <StatusBadge
                          status={job.status}
                          label={job.status === 'failed' ? 'Gagal' : undefined}
                        />
                      ) : (
                        <Badge variant="neutral">Terjadwal</Badge>
                      )
                    ) : (
                      <StatusBadge status="nonaktif" />
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="Belum ada jadwal otomatisasi"
                description="Konfigurasi worker tersedia di halaman Otomatisasi."
                className="py-6"
              />
            )}
          </Card>
        </div>
      </div>

      {/* Aktivitas Sistem Terbaru */}
      <Card padded>
        <CardHeader
          title="Aktivitas sistem terbaru"
          action={<SectionLink to="/log" label="Lihat semua" />}
        />
        {activities.length > 0 ? (
          <ul className="divide-y divide-line">
            {activities.map((item, idx) => (
              <li
                key={`${item.at}-${item.actor}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{item.text}</p>
                  <span className="mt-0.5 block text-xs text-ink-muted">
                    {item.actor}, {formatDateTime(item.at)}
                  </span>
                </div>
                <Badge variant="neutral" dot={false} className="uppercase tracking-wider">
                  {item.category}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="Belum ada aktivitas tercatat"
            description="Jejak audit login, perubahan data, dan otomatisasi akan tampil di sini."
            className="py-6"
          />
        )}
      </Card>
    </div>
  );
}
