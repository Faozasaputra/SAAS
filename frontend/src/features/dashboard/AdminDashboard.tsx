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
      {/* Hero Administrator — Adaptif Permukaan Terang & Gelap */}
      <section className="hero-surface hero-ornament relative overflow-hidden rounded-2xl border p-5 text-ink shadow-card sm:p-7">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-brand/80 to-transparent"
        />
        <div className="relative z-10 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          <div className="flex min-w-0 flex-col justify-between space-y-5 lg:col-span-5">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-brand/30 bg-brand-soft px-3 py-1 text-xs font-bold text-brand-ink">
                  {data.semester ?? 'Belum ada semester aktif'}
                </span>
                {alerts.counts.critical > 0 && (
                  <Link
                    to="/alert"
                    className="inline-flex items-center gap-1.5 rounded-full border border-danger/35 bg-danger-soft px-2.5 py-1 text-xs font-bold text-danger-ink transition hover:opacity-90"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    {alerts.counts.critical} insiden kritis
                  </Link>
                )}
              </div>

              <h1 className="font-editorial text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-[2.1rem]">
                {firstNameGreeting(userFullName)}
              </h1>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-baseline gap-3">
                <strong className="font-display text-4xl font-extrabold tracking-tight text-brand tabular-nums sm:text-5xl">
                  {formatPercent(attendance.average)}
                </strong>
                <span className="text-sm font-medium text-ink-muted">
                  rata-rata kehadiran semua kelas
                </span>
              </div>
              <p className="text-sm leading-relaxed text-ink-muted">
                {attendance.at_risk > 0
                  ? `${attendance.at_risk} peserta kelas berada di bawah batas ${formatPercent(threshold)}.`
                  : `Semua peserta kelas memenuhi batas ${formatPercent(threshold)}.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                to="/presensi"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-on shadow-xs transition hover:bg-brand-hover"
              >
                Lihat presensi
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/otomatisasi"
                className="hero-glass-panel inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold text-ink transition hover:border-brand/45"
              >
                Status worker
              </Link>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-7">{heroVisualization}</div>
        </div>
      </section>

      {/* Ringkasan Statistik Sistem — Lebar kartu lega (>= 200px), bebas teks terpotong */}
      <section
        aria-label="Ringkasan statistik sistem"
        className="grid grid-cols-2 gap-3.5 sm:gap-4 md:grid-cols-3 xl:grid-cols-4"
      >
        <StatCard
          label="Mahasiswa aktif"
          value={formatNumber(counts.students)}
          href="/mahasiswa"
          tone="emerald"
          icon={<GraduationCap className="h-4 w-4" />}
        />
        <StatCard
          label="Dosen aktif"
          value={formatNumber(counts.lecturers)}
          href="/dosen"
          tone="sapphire"
          icon={<UserCheck className="h-4 w-4" />}
        />
        <StatCard
          label="Mata kuliah"
          value={formatNumber(counts.courses)}
          href="/mata-kuliah"
          tone="gold"
          icon={<BookOpen className="h-4 w-4" />}
        />
        <StatCard
          label="Kelas semester ini"
          value={formatNumber(counts.classes)}
          href="/kelas"
          tone="teal"
          icon={<School className="h-4 w-4" />}
        />
        <StatCard
          label="Rata-rata nilai akhir"
          value={formatNumber(grades.average)}
          href="/nilai"
          tone="slate"
          icon={<Award className="h-4 w-4" />}
        />
        <StatCard
          label="Alert terbuka"
          value={formatNumber(openAlerts)}
          href="/alert"
          attention={alerts.counts.critical > 0}
          tone={alerts.counts.critical > 0 ? 'rose' : 'amber'}
          hint={alerts.counts.critical > 0 ? `${alerts.counts.critical} kritis` : undefined}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <StatCard
          label="Email dalam antrean"
          value={formatNumber(queuedEmails)}
          href="/notifikasi#email"
          attention={failedEmails > 0}
          tone={failedEmails > 0 ? 'amber' : 'sapphire'}
          hint={failedEmails > 0 ? `${failedEmails} pengiriman gagal` : undefined}
          icon={<Mail className="h-4 w-4" />}
          className="col-span-2 md:col-span-1 xl:col-span-2"
        />
      </section>

      {/* Kolom Analitik & Pemantauan Operasional */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <Card padded accent="sapphire">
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

          <Card padded accent="emerald">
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

          <Card padded accent="slate">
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
      <Card padded accent="teal">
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
                <Badge variant="neutral" dot={false} className="font-mono text-xs">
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
