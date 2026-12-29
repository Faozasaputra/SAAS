import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProgressRing } from '@/components/charts/ProgressRing';
import { Badge, PassStatusBadge } from '@/components/ui/Badge';
import { Card, CardHeader, StatCard } from '@/components/ui/Card';
import { PresenceMeter } from '@/components/ui/Meters';
import { EmptyState } from '@/components/ui/States';
import type { StudentDashboardData } from '@/types/domain';
import { describeDueCountdown, firstNameGreeting } from '@/utils/due';
import { formatNumber, formatPercent, formatWeekdayDate } from '@/utils/format';
import { OpenAlertsCard, ScheduleAgendaCard, SectionLink } from './DashboardShared';

export interface StudentDashboardProps {
  data: StudentDashboardData;
  userFullName?: string | null;
}

export function StudentDashboard({ data, userFullName }: StudentDashboardProps) {
  const { counts, grades, attendance, threshold, courses, assignments, schedule, alerts } = data;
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
      {/* Hero Mahasiswa */}
      <section className="overflow-hidden rounded-2xl border border-emerald-900 bg-gradient-to-br from-emerald-900 via-emerald-800 to-slate-900 p-6 text-white shadow-card sm:p-7">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-4 lg:col-span-7">
            <div className="space-y-2">
              <span className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-emerald-100">
                {data.semester ?? 'Belum ada semester aktif'}
              </span>
              <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                {firstNameGreeting(userFullName)}
              </h1>
              <p className="text-sm leading-relaxed text-emerald-100/90">{attendanceNotice}</p>
            </div>

            {nextMeeting && (
              <div className="rounded-xl border border-white/15 bg-slate-950/30 p-4 backdrop-blur-sm">
                <p className="text-xs font-medium text-emerald-200">
                  Pertemuan berikutnya, {formatWeekdayDate(nextMeeting.date)}
                </p>
                <strong className="mt-1 block font-display text-base font-bold text-white">
                  {nextMeeting.class_label}, pertemuan {nextMeeting.number}
                </strong>
                <p className="mt-0.5 text-xs text-emerald-100/80">
                  {[nextMeeting.schedule, nextMeeting.room].filter(Boolean).join(', ') ||
                    'Jadwal ruang belum dicantumkan'}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-stretch gap-3.5 lg:col-span-5">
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
              centerLabel={
                counts.assignments ? `${counts.submitted}/${counts.assignments}` : '-'
              }
              caption="Tugas dikumpulkan"
              detail={`${counts.open} belum dikerjakan`}
              href="/tugas"
            />
          </div>
        </div>
      </section>

      {/* Ringkasan Statistik Mahasiswa */}
      <section aria-label="Ringkasan studi" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="Rata-rata nilai"
          value={formatNumber(roundedGradeAvg)}
          href="/nilai"
          icon={<Award className="h-4 w-4" />}
        />
        <StatCard
          label="Mata kuliah"
          value={formatNumber(counts.courses)}
          href="/kelas"
          icon={<BookOpen className="h-4 w-4" />}
        />
        <StatCard
          label="Tugas belum dikerjakan"
          value={formatNumber(counts.open)}
          href="/tugas"
          attention={counts.open > 0}
          icon={<ClipboardList className="h-4 w-4" />}
        />
        <StatCard
          label="Tugas sudah dikumpulkan"
          value={formatNumber(counts.submitted)}
          href="/tugas?selesai=1"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <StatCard
          label="Peringatan akademik"
          value={formatNumber(academicWarnings)}
          href="/alert"
          attention={academicWarnings > 0}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
      </section>

      {/* Mata Kuliah Saya */}
      <Card padded>
        <CardHeader
          title="Mata kuliah saya"
          description={`Garis tegak menandai batas kehadiran ${formatPercent(threshold)}`}
        />
        {courses.length > 0 ? (
          <ul className="divide-y divide-line">
            {courses.map((row) => (
              <li
                key={row.id}
                className="grid grid-cols-1 items-center gap-4 py-4 first:pt-0 last:pb-0 md:grid-cols-12"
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
                    <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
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
                        className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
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
            ))}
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
          <Card padded>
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
