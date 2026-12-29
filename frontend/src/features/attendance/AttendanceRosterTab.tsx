import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, FileSpreadsheet, FileText, Search, Upload } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { UnsavedSaveBar } from '@/components/forms/UnsavedSaveBar';
import { Avatar } from '@/components/ui/Avatar';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SegmentedControl, type SegmentOption } from '@/components/ui/Controls';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { ClassFileImportModal } from '@/features/grades/ClassFileImportModal';
import { useAuth } from '@/hooks/useAuth';
import { attendanceService } from '@/services/attendanceService';
import { classService } from '@/services/classService';
import { queryKeys } from '@/services/queryKeys';
import { useToastStore } from '@/stores/toastStore';
import type {
  AttendanceStatus,
  ExportFormat,
  MeetingAttendanceItem,
} from '@/types/domain';
import { formatDate, formatWeekdayDate } from '@/utils/format';

const ATTENDANCE_SEGMENTS: ReadonlyArray<SegmentOption<AttendanceStatus>> = [
  { value: 'hadir', label: 'Hadir', tone: 'brand' },
  { value: 'izin', label: 'Izin', tone: 'warning' },
  { value: 'sakit', label: 'Sakit', tone: 'warning' },
  { value: 'alpa', label: 'Alpa', tone: 'danger' },
];

const STATUS_LABELS: ReadonlyArray<readonly [AttendanceStatus, string]> = [
  ['hadir', 'hadir'],
  ['izin', 'izin'],
  ['sakit', 'sakit'],
  ['alpa', 'alpa'],
];

interface DraftAttendanceLine {
  status: AttendanceStatus | null;
  note: string;
  arrived_at: string;
}

function todayWibIso(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
}

export function AttendanceRosterTab() {
  const { can } = useAuth();
  const canImportFile = can('grades.write');
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);
  const [searchParams, setSearchParams] = useSearchParams();

  const classesQuery = useQuery({
    queryKey: queryKeys.classes.list({ active: true, per_page: 100 }),
    queryFn: () => classService.listActiveAll(),
  });

  const classes = classesQuery.data ?? [];
  const wantedClassParam = Number(searchParams.get('kelas') || 0);
  const wantedMeetingParam = Number(searchParams.get('pertemuan') || 0);

  const [selectedClassId, setSelectedClassId] = useState<number>(0);
  const [selectedMeetingId, setSelectedMeetingId] = useState<number>(0);
  const [importOpen, setImportOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);

  // Filter lokal pada lembar daftar hadir
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');

  useEffect(() => {
    if (classes.length === 0) return;
    if (selectedClassId && classes.some((c) => c.id === selectedClassId)) return;
    const matched = classes.find((c) => c.id === wantedClassParam) ?? classes[0]!;
    setSelectedClassId(matched.id);
  }, [classes, selectedClassId, wantedClassParam]);

  const meetingsQuery = useQuery({
    queryKey: queryKeys.attendance.meetings(selectedClassId),
    queryFn: () => attendanceService.listClassMeetings(selectedClassId),
    enabled: selectedClassId > 0,
  });

  const today = todayWibIso();
  const eligibleMeetings = useMemo(
    () => (meetingsQuery.data ?? []).filter((m) => m.status !== 'batal' && m.date <= today),
    [meetingsQuery.data, today],
  );

  useEffect(() => {
    if (eligibleMeetings.length === 0) {
      setSelectedMeetingId(0);
      return;
    }
    if (selectedMeetingId && eligibleMeetings.some((m) => m.id === selectedMeetingId)) {
      return;
    }
    const wanted = eligibleMeetings.find((m) => m.id === wantedMeetingParam);
    const pending = eligibleMeetings.find((m) => m.status === 'terjadwal');
    const fallback = eligibleMeetings.at(-1)!;
    setSelectedMeetingId((wanted ?? pending ?? fallback).id);
  }, [eligibleMeetings, selectedMeetingId, wantedMeetingParam]);

  useEffect(() => {
    if (selectedClassId > 0 && selectedMeetingId > 0) {
      const next = new URLSearchParams();
      next.set('kelas', String(selectedClassId));
      next.set('pertemuan', String(selectedMeetingId));
      setSearchParams(next, { replace: true });
    }
  }, [selectedClassId, selectedMeetingId, setSearchParams]);

  const sheetQuery = useQuery({
    queryKey: queryKeys.attendance.sheet(selectedMeetingId),
    queryFn: () => attendanceService.getMeetingSheet(selectedMeetingId),
    enabled: selectedMeetingId > 0,
  });

  const [drafts, setDrafts] = useState<Record<number, DraftAttendanceLine>>({});

  useEffect(() => {
    if (!sheetQuery.data) return;
    const next: Record<number, DraftAttendanceLine> = {};
    for (const item of sheetQuery.data.items) {
      next[item.enrollment_id] = {
        status: item.status,
        note: item.note ?? '',
        arrived_at: item.arrived_at ?? '',
      };
    }
    setDrafts(next);
  }, [sheetQuery.data, sheetQuery.dataUpdatedAt]);

  const sheet = sheetQuery.data;
  const items = sheet?.items ?? [];

  const lineReads = useMemo(() => {
    return items.map((orig: MeetingAttendanceItem) => {
      const draft = drafts[orig.enrollment_id] ?? {
        status: orig.status,
        note: orig.note ?? '',
        arrived_at: orig.arrived_at ?? '',
      };
      const normalizedNote =
        draft.status === 'izin' || draft.status === 'sakit'
          ? draft.note.trim() || null
          : null;
      const normalizedTime =
        draft.status === 'hadir' ? draft.arrived_at || null : null;

      const changed =
        draft.status !== orig.status ||
        normalizedNote !== (orig.note || null) ||
        normalizedTime !== (orig.arrived_at || null);

      return {
        orig,
        draft,
        normalized: {
          enrollment_id: orig.enrollment_id,
          status: draft.status,
          note: normalizedNote,
          arrived_at: normalizedTime,
        },
        changed,
      };
    });
  }, [items, drafts]);

  const missingCount = lineReads.filter((l) => l.draft.status === null).length;
  const isDirty = lineReads.some((l) => l.changed);

  useEffect(() => {
    if (!isDirty) return undefined;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const saveMutation = useMutation({
    mutationFn: () =>
      attendanceService.saveMeetingRecords(selectedMeetingId, {
        items: lineReads
          .filter((l): l is typeof l & { normalized: { status: AttendanceStatus } } =>
            Boolean(l.normalized.status),
          )
          .map((l) => ({
            enrollment_id: l.normalized.enrollment_id,
            status: l.normalized.status!,
            note: l.normalized.note,
            arrived_at: l.normalized.arrived_at,
          })),
      }),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.attendance.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.alerts.all }),
      ]);
      const extraAlerts = [
        res.alerts.created ? `${res.alerts.created} peringatan baru dibuat.` : '',
        res.alerts.resolved ? `${res.alerts.resolved} peringatan pulih.` : '',
      ]
        .filter(Boolean)
        .join(' ');
      pushToast({
        title: 'Presensi disimpan.',
        description: extraAlerts || undefined,
        variant: 'success',
      });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal menyimpan presensi',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const handleExport = async (format: ExportFormat) => {
    if (!selectedMeetingId) return;
    setExportingFormat(format);
    try {
      await attendanceService.exportMeetingSheet(selectedMeetingId, format);
      pushToast({ title: 'Daftar hadir diunduh.', variant: 'success' });
    } catch (error) {
      pushToast({
        title: 'Gagal mengunduh daftar hadir',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setExportingFormat(null);
    }
  };

  const markRemainingPresent = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const item of items) {
        const current = next[item.enrollment_id];
        if (!current || current.status === null) {
          next[item.enrollment_id] = {
            status: 'hadir',
            note: current?.note ?? '',
            arrived_at: current?.arrived_at ?? '',
          };
        }
      }
      return next;
    });
  };

  if (classesQuery.isLoading) {
    return <PageSkeleton />;
  }

  if (classesQuery.isError) {
    return (
      <ErrorState
        error={classesQuery.error}
        onRetry={() => {
          void classesQuery.refetch();
        }}
      />
    );
  }

  if (classes.length === 0) {
    return (
      <Card>
        <EmptyState title="Belum ada kelas di semester aktif" />
      </Card>
    );
  }

  const selectedClass = classes.find((c) => c.id === selectedClassId) ?? null;
  const entryYears = Array.from(new Set(items.map((i) => i.entry_year))).sort((a, b) => a - b);

  const loweredQuery = searchText.trim().toLowerCase();
  const visibleLines = lineReads.filter(({ orig, draft }) => {
    const matchText =
      !loweredQuery || `${orig.name} ${orig.nim}`.toLowerCase().includes(loweredQuery);
    const matchStatus =
      !statusFilter || (draft.status ?? 'kosong') === statusFilter;
    const matchYear = !yearFilter || orig.entry_year === Number(yearFilter);
    return matchText && matchStatus && matchYear;
  });

  const countsText = STATUS_LABELS.map(
    ([st, lbl]) => `${lineReads.filter((l) => l.draft.status === st).length} ${lbl}`,
  ).join(', ');

  const statusSummary =
    missingCount > 0
      ? `${missingCount} peserta belum dipilih. ${countsText}.`
      : `${countsText}.${isDirty ? ' Belum disimpan.' : ''}`;

  return (
    <div className="space-y-4">
      {/* Pemilih Kelas & Pertemuan */}
      <Card className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:px-5">
        <label htmlFor="roster-class-select" className="text-xs font-semibold text-ink-muted">
          Kelas
        </label>
        <select
          id="roster-class-select"
          aria-label="Kelas"
          value={selectedClassId}
          onChange={(e) => {
            setSelectedClassId(Number(e.target.value));
            setSelectedMeetingId(0);
          }}
          className="min-h-10 rounded-lg border border-line-strong bg-elevated px-3 py-2 text-sm font-medium text-ink"
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>

        <label htmlFor="roster-meeting-select" className="text-xs font-semibold text-ink-muted">
          Pertemuan
        </label>
        <select
          id="roster-meeting-select"
          aria-label="Pertemuan"
          value={selectedMeetingId}
          disabled={eligibleMeetings.length === 0}
          onChange={(e) => setSelectedMeetingId(Number(e.target.value))}
          className="min-h-10 rounded-lg border border-line-strong bg-elevated px-3 py-2 text-sm font-medium text-ink disabled:opacity-55"
        >
          {eligibleMeetings.map((m) => (
            <option key={m.id} value={m.id}>
              Pertemuan {m.number}, {formatDate(m.date)}
              {m.status === 'terjadwal' ? ' (belum diisi)' : ''}
            </option>
          ))}
        </select>
      </Card>

      {meetingsQuery.isLoading || sheetQuery.isLoading ? (
        <PageSkeleton />
      ) : meetingsQuery.isError ? (
        <ErrorState
          error={meetingsQuery.error}
          onRetry={() => {
            void meetingsQuery.refetch();
          }}
        />
      ) : eligibleMeetings.length === 0 ? (
        <Card>
          <EmptyState
            title="Belum ada pertemuan yang berlangsung"
            description="Presensi bisa diisi mulai hari pertemuan."
          />
        </Card>
      ) : sheetQuery.isError ? (
        <ErrorState
          error={sheetQuery.error}
          onRetry={() => {
            void sheetQuery.refetch();
          }}
        />
      ) : !sheet || items.length === 0 ? (
        <Card>
          <EmptyState title="Kelas ini belum memiliki peserta" />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* Header Pertemuan & Aksi Berkas/Ekspor */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="font-display text-base font-bold text-ink">
                {sheet.class_label}, pertemuan {sheet.number}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                <span>{formatWeekdayDate(sheet.date)}</span>
                <StatusBadge status={sheet.status} />
                {sheet.topic && <span>· {sheet.topic}</span>}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canImportFile && selectedClass && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Upload className="h-3.5 w-3.5" />}
                  onClick={() => setImportOpen(true)}
                >
                  Isi dari berkas
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                isLoading={exportingFormat === 'pdf'}
                leftIcon={<FileText className="h-3.5 w-3.5" />}
                onClick={() => void handleExport('pdf')}
              >
                PDF
              </Button>
              <Button
                variant="secondary"
                size="sm"
                isLoading={exportingFormat === 'xlsx'}
                leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
                onClick={() => void handleExport('xlsx')}
              >
                Excel
              </Button>
            </div>
          </div>

          {/* Toolbar Filter & Tandai Sisanya Hadir */}
          <div className="flex flex-wrap items-center gap-2.5 border-b border-line px-4 py-3 sm:px-5">
            <div className="relative min-w-[200px] flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              />
              <input
                type="search"
                aria-label="Cari nama atau NIM"
                placeholder="Cari nama atau NIM"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                className="min-h-10 w-full rounded-lg border border-line-strong bg-elevated py-2 pl-9 pr-3 text-sm text-ink"
              />
            </div>

            <select
              aria-label="Filter status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-10 rounded-lg border border-line-strong bg-elevated px-3 py-2 text-sm text-ink"
            >
              <option value="">Semua status</option>
              <option value="hadir">Hadir</option>
              <option value="izin">Izin</option>
              <option value="sakit">Sakit</option>
              <option value="alpa">Alpa</option>
              <option value="kosong">Belum dipilih</option>
            </select>

            <select
              aria-label="Filter angkatan"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="min-h-10 rounded-lg border border-line-strong bg-elevated px-3 py-2 text-sm text-ink"
            >
              <option value="">Semua angkatan</option>
              {entryYears.map((yr) => (
                <option key={yr} value={yr}>
                  Angkatan {yr}
                </option>
              ))}
            </select>

            {missingCount > 0 && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Check className="h-3.5 w-3.5" />}
                onClick={markRemainingPresent}
              >
                Tandai sisanya hadir
              </Button>
            )}
          </div>

          {visibleLines.length === 0 ? (
            <EmptyState
              title="Tidak ada yang cocok"
              description="Ubah kata kunci atau filter Anda."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line bg-sunken/80">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-ink-muted">
                      Mahasiswa
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-ink-muted">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-ink-muted">
                      Waktu hadir
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-ink-muted">
                      Keterangan
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visibleLines.map(({ orig, draft }) => (
                    <tr key={orig.enrollment_id} className="hover:bg-sunken/45">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={orig.name} photo={orig.photo} size="sm" />
                          <div className="min-w-0">
                            <Link
                              to={`/mahasiswa/${orig.student_id}`}
                              className="block truncate font-semibold text-ink hover:text-brand hover:underline"
                            >
                              {orig.name}
                            </Link>
                            <span className="block text-xs text-ink-muted">
                              {orig.nim}, angkatan {orig.entry_year}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <SegmentedControl
                          name={`presensi-${orig.enrollment_id}`}
                          ariaLabel={`Presensi ${orig.name}`}
                          value={draft.status}
                          options={ATTENDANCE_SEGMENTS}
                          onChange={(nextStatus) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [orig.enrollment_id]: {
                                ...draft,
                                status: nextStatus,
                              },
                            }))
                          }
                        />
                      </td>

                      <td className="px-4 py-3">
                        {draft.status === 'hadir' ? (
                          <input
                            type="time"
                            aria-label={`Waktu hadir ${orig.name}`}
                            value={draft.arrived_at}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [orig.enrollment_id]: {
                                  ...draft,
                                  arrived_at: e.target.value,
                                },
                              }))
                            }
                            className="min-h-9 rounded-lg border border-line-strong bg-elevated px-2.5 py-1 text-xs text-ink"
                          />
                        ) : (
                          <span className="text-xs text-ink-subtle">-</span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {draft.status === 'izin' || draft.status === 'sakit' ? (
                          <input
                            type="text"
                            maxLength={160}
                            placeholder="Keterangan"
                            aria-label={`Keterangan ${orig.name}`}
                            value={draft.note}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [orig.enrollment_id]: {
                                  ...draft,
                                  note: e.target.value,
                                },
                              }))
                            }
                            className="min-h-9 w-full min-w-[160px] rounded-lg border border-line-strong bg-elevated px-3 py-1.5 text-xs text-ink"
                          />
                        ) : (
                          <span className="text-xs text-ink-subtle">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <UnsavedSaveBar
            statusText={statusSummary}
            submitLabel="Simpan presensi"
            disabled={missingCount > 0 || !isDirty}
            isLoading={saveMutation.isPending}
            onSave={() => saveMutation.mutate()}
          />
        </Card>
      )}

      {canImportFile && selectedClass && (
        <ClassFileImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          kind="presensi"
          classInfo={{ id: selectedClass.id, label: selectedClass.label }}
          onCommitted={() => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.attendance.all });
            void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
          }}
        />
      )}
    </div>
  );
}
