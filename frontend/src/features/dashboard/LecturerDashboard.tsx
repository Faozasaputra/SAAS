import {
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  Calendar,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  School,
  TrendingUp,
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
  {
    icon: Calendar,
    label: 'Kelola pertemuan',
    href: '/kelas?buka=pertemuan',
    iconClass:
      'bg-sky-500/15 text-sky-700 ring-1 ring-sky-500/25 dark:bg-sky-400/15 dark:text-sky-300 dark:ring-sky-400/25 group-hover:bg-sky-500 group-hover:text-white',
    hoverClass: 'hover:border-sky-400/60 hover:bg-sky-50/70 dark:hover:bg-sky-500/10',
  },
  {
    icon: ClipboardList,
    label: 'Buat tugas',
    href: '/tugas?buat=1',
    iconClass:
      'bg-cyan-500/15 text-cyan-700 ring-1 ring-cyan-500/25 dark:bg-cyan-400/15 dark:text-cyan-300 dark:ring-cyan-400/25 group-hover:bg-cyan-500 group-hover:text-white',
    hoverClass: 'hover:border-cyan-400/60 hover:bg-cyan-50/70 dark:hover:bg-cyan-500/10',
  },
  {
    icon: Award,
    label: 'Input nilai',
    href: '/kelas?buka=nilai',
    iconClass:
      'bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/25 dark:bg-amber-400/15 dark:text-amber-300 dark:ring-amber-400/25 group-hover:bg-amber-500 group-hover:text-white',
    hoverClass: 'hover:border-amber-400/60 hover:bg-amber-50/70 dark:hover:bg-amber-500/10',
  },
  {
    icon: CheckSquare,
    label: 'Kelola presensi',
    href: '/presensi',
    iconClass:
      'bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/25 dark:bg-emerald-400/15 dark:text-emerald-300 dark:ring-emerald-400/25 group-hover:bg-emerald-500 group-hover:text-white',
    hoverClass: 'hover:border-emerald-400/60 hover:bg-emerald-50/70 dark:hover:bg-emerald-500/10',
  },
  {
    icon: Users,
    label: 'Lihat daftar mahasiswa',
    href: '/mahasiswa',
    iconClass:
      'bg-teal-500/15 text-teal-700 ring-1 ring-teal-500/25 dark:bg-teal-400/15 dark:text-teal-300 dark:ring-teal-400/25 group-hover:bg-teal-500 group-hover:text-white',
    hoverClass: 'hover:border-teal-400/60 hover:bg-teal-50/70 dark:hover:bg-teal-500/10',
  },
  {
    icon: FileSpreadsheet,
    label: 'Lihat laporan kelas',
    href: '/laporan',
    iconClass:
      'bg-blue-500/15 text-blue-700 ring-1 ring-blue-500/25 dark:bg-blue-400/15 dark:text-blue-300 dark:ring-blue-400/25 group-hover:bg-blue-500 group-hover:text-white',
    hoverClass: 'hover:border-blue-400/60 hover:bg-blue-50/70 dark:hover:bg-blue-500/10',
  },
] as const;

function scorePredicate(score: number | null): { letter: string; label: string } {
  if (score === null) return { letter: '—', label: 'Belum tersedia' };
  if (score >= 85) return { letter: 'A', label: 'Sangat baik' };
  if (score >= 75) return { letter: 'B', label: 'Baik' };
  if (score >= 65) return { letter: 'C', label: 'Cukup' };
  if (score >= 55) return { letter: 'D', label: 'Perlu pendampingan' };
  return { letter: 'E', label: 'Perlu perhatian' };
}

function LecturerExecutivePanel({
  attendanceAverage,
  gradeAverage,
  threshold,
  reviewCount,
  unfinishedCount,
}: {
  attendanceAverage: number | null;
  gradeAverage: number | null;
  threshold: number;
  reviewCount: number;
  unfinishedCount: number;
}) {
  const attValue = Math.max(0, Math.min(100, attendanceAverage ?? 0));
  const gradeValue = Math.max(0, Math.min(100, gradeAverage ?? 0));
  const attOk = attendanceAverage === null || attendanceAverage >= threshold;
  const predicate = scorePredicate(gradeAverage);

  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    attendanceAverage === null ? circumference : circumference * (1 - attValue / 100);

  return (
    <div className="hero-glass-panel rounded-2xl border p-4 shadow-xs backdrop-blur-md sm:p-5">
      <div className="mb-3.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-ink-muted uppercase">
          <TrendingUp className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
          Ringkasan Kinerja Kelas
        </span>
        <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink-muted tabular-nums">
          Batas {formatPercent(threshold)}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* KPI 1: Kehadiran dengan Mini SVG Gauge */}
        <Link
          to="/presensi"
          className="group flex items-center gap-3.5 rounded-xl border border-line bg-surface p-3.5 transition hover:border-brand/45 hover:shadow-xs"
        >
          <div className="relative h-16 w-16 shrink-0">
            <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90" aria-hidden="true">
              <circle
                cx="32"
                cy="32"
                r={radius}
                fill="none"
                strokeWidth="6"
                className="stroke-sunken"
              />
              <circle
                cx="32"
                cy="32"
                r={radius}
                fill="none"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className={`transition-all duration-700 ${
                  attendanceAverage === null
                    ? 'stroke-line-strong'
                    : attOk
                      ? 'stroke-success'
                      : 'stroke-danger'
                }`}
              />
            </svg>
            <span
              className={`absolute inset-0 flex items-center justify-center font-mono text-[11px] font-bold tabular-nums ${
                attOk ? 'text-success-ink' : 'text-danger-ink'
              }`}
            >
              {attendanceAverage === null ? '—' : `${Math.round(attValue)}%`}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-1">
              <strong className="block font-display text-2xl font-extrabold leading-none text-brand tabular-nums">
                {formatPercent(attendanceAverage)}
              </strong>
              <ArrowUpRight
                className="h-3.5 w-3.5 shrink-0 text-ink-subtle transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand"
                aria-hidden="true"
              />
            </div>
            <p className="mt-1.5 text-xs font-medium leading-snug text-ink-muted">
              rata-rata kehadiran mahasiswa
            </p>
          </div>
        </Link>

        {/* KPI 2: Nilai Akhir dengan Skala Predikat */}
        <Link
          to="/kelas?buka=nilai"
          className="group flex flex-col justify-between rounded-xl border border-line bg-surface p-3.5 transition hover:border-brand/45 hover:shadow-xs"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <strong className="block font-display text-2xl font-extrabold leading-none text-ink tabular-nums">
                {formatNumber(gradeAverage)}
              </strong>
              <p className="mt-1.5 text-xs font-medium leading-snug text-ink-muted">
                rata-rata nilai akhir
              </p>
            </div>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-brand/25 bg-brand-soft font-mono text-xs font-bold text-brand-ink">
              {predicate.letter}
            </span>
          </div>

          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-sunken">
              <div
                style={{ width: `${gradeAverage === null ? 0 : gradeValue}%` }}
                className="h-full rounded-full bg-brand transition-all duration-700"
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-ink-muted">
              <span>{predicate.label}</span>
              <span className="inline-flex items-center gap-0.5 font-semibold text-brand">
                Nilai
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </span>
            </div>
          </div>
        </Link>
      </div>

      {/* Baris Ringkasan Tindak Lanjut Evaluasi */}
      <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-line pt-3">
        <Link
          to="/tugas?periksa=1"
          className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface/80 px-3 py-2 text-xs transition hover:border-warning/40 hover:bg-warning-soft/50"
        >
          <span className="flex items-center gap-1.5 truncate text-ink-muted">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                reviewCount > 0 ? 'bg-warning' : 'bg-success'
              }`}
              aria-hidden="true"
            />
            <span className="truncate">Perlu dinilai</span>
          </span>
          <strong className="font-mono font-bold text-ink tabular-nums">
            {formatNumber(reviewCount)}
          </strong>
        </Link>
        <Link
          to="/presensi"
          className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface/80 px-3 py-2 text-xs transition hover:border-brand/40 hover:bg-brand-soft/50"
        >
          <span className="flex items-center gap-1.5 truncate text-ink-muted">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                unfinishedCount > 0 ? 'bg-brand' : 'bg-success'
              }`}
              aria-hidden="true"
            />
            <span className="truncate">Presensi tertunda</span>
          </span>
          <strong className="font-mono font-bold text-ink tabular-nums">
            {formatNumber(unfinishedCount)}
          </strong>
        </Link>
      </div>
    </div>
  );
}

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
      {/* Hero Dosen — Analitik Eksekutif 2D Modern tanpa 3D */}
      <section className="hero-surface hero-ornament relative overflow-hidden rounded-2xl border p-5 text-ink shadow-card sm:p-7">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-brand/80 to-transparent"
        />
        <div className="relative z-10 grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-4 lg:col-span-6">
            <div className="space-y-2">
              <span className="inline-flex items-center rounded-full border border-brand/30 bg-brand-soft px-3 py-1 text-xs font-bold text-brand-ink">
                {data.semester ?? 'Belum ada semester aktif'}
              </span>
              <h1 className="font-editorial text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-[2.1rem]">
                {firstNameGreeting(userFullName)}
              </h1>
            </div>

            {nextMeeting ? (
              <div className="hero-glass-panel rounded-2xl border p-4 backdrop-blur-md sm:p-5">
                <p className="text-xs font-bold text-brand-ink dark:text-brand">
                  Pertemuan berikutnya, {formatWeekdayDate(nextMeeting.date)}
                </p>
                <strong className="mt-1 block font-display text-lg font-bold text-ink">
                  {nextMeeting.class_label}, pertemuan {nextMeeting.number}
                </strong>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                  {[nextMeeting.topic, nextMeeting.schedule, nextMeeting.room]
                    .filter(Boolean)
                    .join(', ') || 'Rincian ruang dan topik dapat dilengkapi di halaman kelas.'}
                </p>
                <Link
                  to={`/kelas/${nextMeeting.class_id}#pertemuan`}
                  className="mt-3.5 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-brand-on shadow-xs transition hover:bg-brand-hover"
                >
                  Buka pertemuan
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            ) : (
              <p className="hero-glass-panel rounded-2xl border px-4 py-3.5 text-sm text-ink-muted backdrop-blur-md">
                Tidak ada pertemuan terjadwal.
              </p>
            )}
          </div>

          <div className="min-w-0 lg:col-span-6">
            <LecturerExecutivePanel
              attendanceAverage={attendance.average}
              gradeAverage={roundedGradeAvg}
              threshold={threshold}
              reviewCount={counts.review}
              unfinishedCount={counts.unfinished}
            />
          </div>
        </div>
      </section>

      {/* Akses Cepat Mengajar */}
      <nav
        aria-label="Akses cepat"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6"
      >
        {QUICK_ACTIONS.map(({ icon: Icon, label, href, iconClass, hoverClass }) => (
          <Link
            key={href}
            to={href}
            className={`group flex min-h-12 items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-3 text-xs font-semibold text-ink shadow-card transition-all duration-150 hover:-translate-y-0.5 hover:shadow-card-hover ${hoverClass}`}
          >
            <span
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 ${iconClass}`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="leading-snug">{label}</span>
          </Link>
        ))}
      </nav>

      {/* Ringkasan Statistik Dosen */}
      <section
        aria-label="Ringkasan pengajaran"
        className="grid grid-cols-2 gap-3.5 sm:gap-4 md:grid-cols-3 xl:grid-cols-5"
      >
        <StatCard
          label="Mata kuliah diampu"
          value={formatNumber(counts.courses)}
          href="/mata-kuliah"
          tone="sapphire"
          icon={<BookOpen className="h-4 w-4" />}
        />
        <StatCard
          label="Kelas aktif"
          value={formatNumber(counts.classes)}
          href="/kelas"
          tone="gold"
          icon={<School className="h-4 w-4" />}
        />
        <StatCard
          label="Mahasiswa"
          value={formatNumber(counts.students)}
          href="/mahasiswa"
          tone="teal"
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          label="Tugas perlu diperiksa"
          value={formatNumber(counts.review)}
          href="/tugas?periksa=1"
          attention={counts.review > 0}
          tone={counts.review > 0 ? 'amber' : 'emerald'}
          icon={<ClipboardCheck className="h-4 w-4" />}
        />
        <StatCard
          label="Pertemuan belum diselesaikan"
          value={formatNumber(counts.unfinished)}
          href="/presensi"
          attention={counts.unfinished > 0}
          tone={counts.unfinished > 0 ? 'rose' : 'slate'}
          icon={<Clock className="h-4 w-4" />}
          className="col-span-2 md:col-span-1"
        />
      </section>

      {/* Kolom Pekerjaan & Analitik Kelas 2D Interaktif */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <Card padded accent="amber">
            <CardHeader
              title="Perlu Anda tangani"
              action={<SectionLink to="/tugas" label="Semua tugas" />}
            />
            {hasWorkItems ? (
              <ul className="divide-y divide-line">
                {review.map((row) => (
                  <li
                    key={`review-${row.id}`}
                    className="flex items-start gap-3.5 py-3 first:pt-0 last:pb-0"
                  >
                    <span
                      className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning-ink"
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
                    className="flex items-start gap-3.5 py-3 first:pt-0 last:pb-0"
                  >
                    <span
                      className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink"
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

          <Card padded accent="emerald">
            <CardHeader
              title="Rata-rata kehadiran per kelas"
              description="Klik batang kelas untuk langsung meninjau rincian presensi"
              action={<SectionLink to="/presensi" label="Presensi" />}
            />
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

          <Card padded accent="sapphire">
            <CardHeader
              title="Rata-rata nilai per kelas"
              description="Perbandingan capaian nilai akhir mahasiswa antar kelas diampu"
              action={<SectionLink to="/laporan" label="Laporan" />}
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
