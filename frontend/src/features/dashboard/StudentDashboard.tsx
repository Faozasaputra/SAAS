import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
} from 'lucide-react';
import { Suspense, lazy } from 'react';
import { Link } from 'react-router-dom';
import { ProgressRing } from '@/components/charts/ProgressRing';
import { useWebGLSupport } from '@/components/three/hooks/useWebGLSupport';
import { Badge, PassStatusBadge } from '@/components/ui/Badge';
import { Card, CardHeader, StatCard } from '@/components/ui/Card';
import { PresenceMeter } from '@/components/ui/Meters';
import { EmptyState } from '@/components/ui/States';
import type { StudentDashboardData } from '@/types/domain';
import { describeDueCountdown, firstNameGreeting } from '@/utils/due';
import { formatNumber, formatPercent, formatWeekdayDate } from '@/utils/format';
import { OpenAlertsCard, ScheduleAgendaCard, SectionLink } from './DashboardShared';

const LazyStudentProgressScene3D = lazy(
  () => import('@/components/three/scenes/StudentProgressScene3D'),
);

export interface StudentDashboardProps {
  data: StudentDashboardData;
  userFullName?: string | null;
}

export function StudentDashboard({ data, userFullName }: StudentDashboardProps) {
  const { counts, grades, attendance, threshold, courses, assignments, schedule, alerts } = data;
  const webglSupported = useWebGLSupport();
  const [nextMeeting] = schedule;
  const lowAttendance = attendance.average !== null && attendance.average < threshold;
  const academicWarnings = alerts.counts.critical + alerts.counts.warning;
  const roundedGradeAvg =
    grades.average === null ? null : Math.round(grades.average * 10) / 10;
  const submittedShare = counts.assignments
    ? (counts.submitted / counts.assignments) * 100
    : null;

  const attendanceNotice =
    attendance.at_risk > 0
      ? `Kehadiran Anda di bawah batas pada ${attendance.at_risk} mata kuliah. Periksa rinciannya di bawah.`
      : attendance.average === null
        ? 'Kehadiran muncul setelah pertemuan pertama.'
        : 'Kehadiran Anda memenuhi batas di semua mata kuliah.';

  return (
    <div className="space-y-6">
      {/* Hero Mahasiswa — Aksen Botanical Jade */}
      <section className="hero-surface hero-ornament relative overflow-hidden rounded-2xl border p-5 text-ink shadow-card sm:p-7">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-brand/80 to-transparent"
        />
        <div className="relative z-10 grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-4 lg:col-span-7">
            <div className="space-y-2">
              <span className="inline-flex items-center rounded-full border border-brand/30 bg-brand-soft px-3 py-1 text-xs font-bold text-brand-ink">
                {data.semester ?? 'Belum ada semester aktif'}
              </span>
              <h1 className="font-editorial text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-[2.1rem]">
                {firstNameGreeting(userFullName)}
              </h1>
              <p className="text-sm leading-relaxed text-ink-muted">{attendanceNotice}</p>
            </div>

            {nextMeeting && (
              <div className="hero-glass-panel rounded-2xl border p-4 backdrop-blur-md">
                <p className="text-xs font-bold text-brand-ink dark:text-brand">
                  Pertemuan berikutnya, {formatWeekdayDate(nextMeeting.date)}
                </p>
                <strong className="mt-1 block font-display text-base font-bold text-ink">
                  {nextMeeting.class_label}, pertemuan {nextMeeting.number}
                </strong>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {[nextMeeting.schedule, nextMeeting.room].filter(Boolean).join(', ') ||
                    'Jadwal ruang belum dicantumkan'}
                </p>
              </div>
            )}
          </div>

          <div className="min-w-0 lg:col-span-5">
            {(() => {
              const submittedLabel = counts.assignments
                ? `${counts.submitted}/${counts.assignments}`
                : '-';
              const rings2D = (
                <div className="grid grid-cols-2 items-stretch gap-3 sm:gap-4">
                  <ProgressRing
                    percent={attendance.average}
                    centerLabel={formatPercent(attendance.average)}
                    caption="Rata-rata kehadiran"
                    detail={`batas ${formatPercent(threshold)}`}
                    href="/presensi"
                    zone={lowAttendance ? 'kurang' : null}
                  />
                  <ProgressRing
                    percent={submittedShare}
                    centerLabel={submittedLabel}
                    caption="Tugas dikumpulkan"
                    detail={`${counts.open} belum dikerjakan`}
                    href="/tugas"
                  />
                </div>
              );

              return webglSupported ? (
                <Suspense fallback={rings2D}>
                  <LazyStudentProgressScene3D
                    attendanceAverage={attendance.average}
                    threshold={threshold}
                    lowAttendance={lowAttendance}
                    submittedShare={submittedShare}
                    submittedLabel={submittedLabel}
                    openAssignments={counts.open}
                    fallback2D={rings2D}
                  />
                </Suspense>
              ) : (
                rings2D
              );
            })()}
          </div>
        </div>
      </section>

      {/* Ringkasan Statistik Mahasiswa — 5 Warna Berbeda & Harmonis */}
      <section
        aria-label="Ringkasan studi"
        className="grid grid-cols-2 gap-3.5 sm:gap-4 md:grid-cols-3 xl:grid-cols-5"
      >
        <StatCard
          label="Rata-rata nilai"
          value={formatNumber(roundedGradeAvg)}
          href="/nilai"
          tone="gold"
          icon={<Award className="h-4 w-4" />}
        />
        <StatCard
          label="Mata kuliah"
          value={formatNumber(counts.courses)}
          href="/kelas"
          tone="sapphire"
          icon={<BookOpen className="h-4 w-4" />}
        />
        <StatCard
          label="Tugas belum dikerjakan"
          value={formatNumber(counts.open)}
          href="/tugas"
          attention={counts.open > 0}
          tone={counts.open > 0 ? 'amber' : 'slate'}
          icon={<ClipboardList className="h-4 w-4" />}
        />
        <StatCard
          label="Tugas sudah dikumpulkan"
          value={formatNumber(counts.submitted)}
          href="/tugas?selesai=1"
          tone="emerald"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <StatCard
          label="Peringatan akademik"
          value={formatNumber(academicWarnings)}
          href="/alert"
          attention={academicWarnings > 0}
          tone="rose"
          icon={<AlertTriangle className="h-4 w-4" />}
          className="col-span-2 md:col-span-1"
        />
      </section>

      {/* Mata Kuliah Saya */}
      <Card padded accent="emerald">
        <CardHeader
          title="Mata kuliah saya"
          description={`Garis tegak menandai batas kehadiran ${formatPercent(threshold)}`}
        />
        {courses.length > 0 ? (
          <ul className="space-y-3">
            {courses.map((row) => {
              const railClass =
                row.zone === 'kurang'
                  ? 'border-l-rose-500 bg-rose-50/40 dark:bg-rose-500/[0.06]'
                  : row.zone === 'mendekati'
                    ? 'border-l-amber-500 bg-amber-50/40 dark:bg-amber-500/[0.06]'
                    : 'border-l-emerald-500 bg-emerald-50/35 dark:bg-emerald-500/[0.05]';
              return (
                <li
                  key={row.id}
                  className={`grid grid-cols-1 items-center gap-4 rounded-xl border border-line border-l-[3px] px-4 py-3.5 transition-colors hover:border-brand/35 md:grid-cols-12 ${railClass}`}
                >
                <div className="min-w-0 md:col-span-5">
                  <Link
                    to={`/kelas/${row.id}#nilai`}
                    className="block font-semibold text-ink hover:text-brand hover:underline"
                  >
                    {row.label}
                  </Link>
                  <span className="mt-0.5 block text-xs text-ink-muted">
                    {[row.lecturer, row.schedule, row.room].filter(Boolean).join(', ')}
                  </span>
                </div>

                {/* Kolom Kehadiran */}
                <div className="space-y-1.5 md:col-span-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-muted">
                      {row.held > 0
                        ? `Hadir ${row.present} dari ${row.held}`
                        : 'Belum ada pertemuan'}
                    </span>
                  </div>
                  {row.held > 0 ? (
                    <PresenceMeter
                      percent={row.percent}
                      zone={row.zone}
                      threshold={threshold}
                      barClassName="w-full flex-1"
                      className="w-full justify-between"
                    />
                  ) : (
                    <div className="relative h-2 w-full overflow-hidden rounded-full bg-sunken">
                      <span
                        aria-hidden="true"
                        style={{ left: `${Math.max(0, Math.min(100, threshold))}%` }}
                        title={`Batas ${formatPercent(threshold)}`}
                        className="absolute inset-y-0 w-0.5 bg-slate-900/50 dark:bg-white/60"
                      />
                    </div>
                  )}
                </div>

                {/* Kolom Nilai / Komponen */}
                <div className="space-y-1.5 md:col-span-3">
                  {row.final_score !== null ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 md:justify-end">
                      <span className="text-sm text-ink tabular-nums">
                        <strong className="font-bold">{formatNumber(row.final_score)}</strong>{' '}
                        {row.letter ? `(${row.letter})` : ''}
                      </span>
                      <PassStatusBadge isPassed={row.is_passed} />
                    </div>
                  ) : (
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-ink-muted">
                          {row.missing.length > 0
                            ? `Menunggu ${row.missing.join(', ')}`
                            : 'Belum ada nilai'}
                        </span>
                        <span className="shrink-0 font-semibold text-ink tabular-nums">
                          {formatNumber(row.assessed)}%
                        </span>
                      </div>
                      <div
                        title="Bobot yang sudah dinilai"
                        className="h-2 w-full overflow-hidden rounded-full bg-sunken"
                      >
                        <div
                          style={{ width: `${Math.max(0, Math.min(100, row.assessed))}%` }}
                          className="h-full rounded-full bg-brand transition-all duration-500"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            title="Anda belum terdaftar di kelas mana pun"
            description="Hubungi bagian akademik bila ini tidak sesuai."
            className="py-8"
          />
        )}
      </Card>

      {/* Tugas Terdekat, Peringatan Akademik, dan Jadwal Perkuliahan */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <Card padded accent="amber">
            <CardHeader
              title="Tugas terdekat"
              action={<SectionLink to="/tugas" label="Semua tugas" />}
            />
            {assignments.length > 0 ? (
              <ul className="divide-y divide-line">
                {assignments.map((row) => {
                  const dueInfo = describeDueCountdown(row.due_at);
                  return (
                    <li
                      key={row.id}
                      className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/tugas/${row.id}`}
                          className="block font-semibold text-ink hover:text-brand hover:underline"
                        >
                          {row.title}
                        </Link>
                        <span className="mt-0.5 block text-xs text-ink-muted">
                          {row.class_label}
                        </span>
                      </div>
                      <Badge variant={dueInfo.variant}>{dueInfo.label}</Badge>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState
                title="Tidak ada tugas yang menunggu"
                description="Tugas baru dari dosen akan muncul di sini."
                className="py-6"
              />
            )}
          </Card>

          <OpenAlertsCard alerts={alerts} title="Peringatan akademik" />
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-5">
          <ScheduleAgendaCard
            title="Jadwal perkuliahan"
            rows={schedule}
            emptyTitle="Tidak ada pertemuan terjadwal"
          />
        </div>
      </div>
    </div>
  );
}
