import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  School,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ClassComparisonBarChart } from '@/components/charts/ClassComparisonBarChart';
import { Card, CardHeader, StatCard } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/States';
import type { LecturerDashboardData } from '@/types/domain';
import { firstNameGreeting } from '@/utils/due';
import {
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatWeekdayDate,
} from '@/utils/format';
import {
  AttendanceTrendCard,
  OpenAlertsCard,
  ScheduleAgendaCard,
  SectionLink,
} from './DashboardShared';

const QUICK_ACTIONS = [
  { icon: Calendar, label: 'Kelola pertemuan', href: '/kelas?buka=pertemuan' },
  { icon: ClipboardList, label: 'Buat tugas', href: '/tugas?buat=1' },
  { icon: Award, label: 'Input nilai', href: '/kelas?buka=nilai' },
  { icon: CheckSquare, label: 'Kelola presensi', href: '/presensi' },
  { icon: Users, label: 'Lihat daftar mahasiswa', href: '/mahasiswa' },
  { icon: FileSpreadsheet, label: 'Lihat laporan kelas', href: '/laporan' },
] as const;

export interface LecturerDashboardProps {
  data: LecturerDashboardData;
  userFullName?: string | null;
}

export function LecturerDashboard({ data, userFullName }: LecturerDashboardProps) {
  const { counts, attendance, grades, threshold, schedule, review, unfinished, alerts } = data;
  const [nextMeeting] = schedule;
  const heldAttendanceClasses = attendance.classes.filter(
    (row): row is (typeof attendance.classes)[number] & { percent: number } =>
      row.held > 0 && row.percent !== null,
  );
  const roundedGradeAvg =
    grades.average === null ? null : Math.round(grades.average * 10) / 10;
  const hasWorkItems = review.length > 0 || unfinished.length > 0;

  return (
    <div className="space-y-6">
      {/* Hero Dosen */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 p-6 text-white shadow-card sm:p-7">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-4 lg:col-span-7">
            <div className="space-y-2">
              <span className="inline-flex items-center rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200">
                {data.semester ?? 'Belum ada semester aktif'}
              </span>
              <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                {firstNameGreeting(userFullName)}
              </h1>
            </div>

            {nextMeeting ? (
              <div className="rounded-xl border border-white/15 bg-slate-950/35 p-4 backdrop-blur-sm">
                <p className="text-xs font-medium text-emerald-200">
                  Pertemuan berikutnya, {formatWeekdayDate(nextMeeting.date)}
                </p>
                <strong className="mt-1 block font-display text-lg font-bold text-white">
                  {nextMeeting.class_label}, pertemuan {nextMeeting.number}
                </strong>
                <p className="mt-0.5 text-xs text-slate-300">
                  {[nextMeeting.topic, nextMeeting.schedule, nextMeeting.room]
                    .filter(Boolean)
                    .join(', ') || 'Rincian ruang dan topik dapat dilengkapi di halaman kelas.'}
                </p>
                <Link
                  to={`/kelas/${nextMeeting.class_id}#pertemuan`}
                  className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
                >
                  Buka pertemuan
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            ) : (
              <p className="rounded-xl border border-white/10 bg-slate-950/25 px-4 py-3 text-sm text-slate-300">
                Tidak ada pertemuan terjadwal.
              </p>
            )}
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-5">
            <div className="rounded-2xl border border-white/15 bg-slate-950/35 p-5">
              <strong className="block font-display text-3xl font-extrabold text-emerald-300 tabular-nums sm:text-4xl">
                {formatPercent(attendance.average)}
              </strong>
              <p className="mt-1.5 text-xs font-medium text-slate-300">
                rata-rata kehadiran mahasiswa
              </p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-slate-950/35 p-5">
              <strong className="block font-display text-3xl font-extrabold text-white tabular-nums sm:text-4xl">
                {formatNumber(roundedGradeAvg)}
              </strong>
              <p className="mt-1.5 text-xs font-medium text-slate-300">rata-rata nilai akhir</p>
            </div>
          </div>
        </div>
      </section>

      {/* Akses Cepat Mengajar */}
      <nav
        aria-label="Akses cepat"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
      >
        {QUICK_ACTIONS.map(({ icon: Icon, label, href }) => (
          <Link
            key={href}
            to={href}
            className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-3 text-xs font-semibold text-ink shadow-card transition hover:border-brand/50 hover:bg-brand-soft/50 hover:text-brand-ink"
          >
            <Icon className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
            <span className="leading-snug">{label}</span>
          </Link>
        ))}
      </nav>

      {/* Ringkasan Statistik Dosen */}
      <section aria-label="Ringkasan pengajaran" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="Mata kuliah diampu"
          value={formatNumber(counts.courses)}
          href="/mata-kuliah"
          icon={<BookOpen className="h-4 w-4" />}
        />
        <StatCard
          label="Kelas aktif"
          value={formatNumber(counts.classes)}
          href="/kelas"
          icon={<School className="h-4 w-4" />}
        />
        <StatCard
          label="Mahasiswa"
          value={formatNumber(counts.students)}
          href="/mahasiswa"
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          label="Tugas perlu diperiksa"
          value={formatNumber(counts.review)}
          href="/tugas?periksa=1"
          attention={counts.review > 0}
          icon={<ClipboardCheck className="h-4 w-4" />}
        />
        <StatCard
          label="Pertemuan belum diselesaikan"
          value={formatNumber(counts.unfinished)}
          href="/presensi"
          attention={counts.unfinished > 0}
          icon={<Clock className="h-4 w-4" />}
        />
      </section>

      {/* Kolom Pekerjaan & Analitik Kelas */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <Card padded>
            <CardHeader
              title="Perlu Anda tangani"
              action={<SectionLink to="/tugas" label="Semua tugas" />}
            />
            {hasWorkItems ? (
              <ul className="divide-y divide-line">
                {review.map((row) => (
                  <li
                    key={`review-${row.id}`}
                    className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <span
                      className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning-ink"
                      aria-hidden="true"
                    >
                      <ClipboardList className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/tugas/${row.id}`}
                        className="block font-semibold text-ink hover:text-brand hover:underline"
                      >
                        Periksa {row.waiting} pengumpulan: {row.title}
                      </Link>
                      <span className="mt-0.5 block text-xs text-ink-muted">
                        {row.class_label}, batas waktu {formatDateTime(row.due_at)}
                      </span>
                    </div>
                  </li>
                ))}
                {unfinished.map((row) => (
                  <li
                    key={`unfinished-${row.id}`}
                    className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <span
                      className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-ink"
                      aria-hidden="true"
                    >
                      <CheckSquare className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/presensi?kelas=${row.class_id}&pertemuan=${row.id}`}
                        className="block font-semibold text-ink hover:text-brand hover:underline"
                      >
                        Isi presensi {row.class_label}, pertemuan {row.number}
                      </Link>
                      <span className="mt-0.5 block text-xs text-ink-muted">
                        {formatDate(row.date)}
                        {row.topic ? `, ${row.topic}` : ''}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="Semua pekerjaan selesai"
                description="Pengumpulan sudah dinilai dan presensi sudah diisi."
                className="py-6"
              />
            )}
          </Card>

          <Card padded>
            <CardHeader title="Rata-rata kehadiran per kelas" />
            {heldAttendanceClasses.length > 0 ? (
              <ClassComparisonBarChart
                rows={heldAttendanceClasses.map((row) => ({
                  id: row.id,
                  label: row.label,
                  value: row.percent,
                  zone: row.zone,
                }))}
                metricName="Kehadiran"
                unit="%"
                threshold={threshold}
              />
            ) : (
              <EmptyState
                title="Belum ada presensi"
                description="Grafik muncul setelah presensi pertama disimpan."
                className="py-8"
              />
            )}
          </Card>

          <Card padded>
            <CardHeader title="Rata-rata nilai per kelas" />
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

          <AttendanceTrendCard trend={attendance.trend} threshold={threshold} />
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-5">
          <ScheduleAgendaCard
            title="Jadwal pertemuan"
            rows={schedule}
            emptyTitle="Tidak ada pertemuan terjadwal"
            emptyDescription="Tambahkan pertemuan dari halaman kelas."
          />
          <OpenAlertsCard alerts={alerts} />
        </div>
      </div>
    </div>
  );
}
