import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, FileText, History, SlidersHorizontal, Upload } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { UnsavedSaveBar } from '@/components/forms/UnsavedSaveBar';
import { Avatar } from '@/components/ui/Avatar';
import { PassStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, Notice } from '@/components/ui/Card';
import { WeightDistributionBar } from '@/components/ui/Meters';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { useAuth } from '@/hooks/useAuth';
import { gradeService } from '@/services/gradeService';
import { queryKeys } from '@/services/queryKeys';
import { useToastStore } from '@/stores/toastStore';
import type { AcademicClass, ExportFormat, GradeComponent, GradeRow } from '@/types/domain';
import { cn } from '@/utils/cn';
import { formatNumber, parseLocaleDecimal } from '@/utils/format';
import { ClassFileImportModal } from './ClassFileImportModal';
import { GradeCompositionModal } from './GradeCompositionModal';
import { GradeHistoryModal } from './GradeHistoryModal';

export interface ClassGradesTabProps {
  klass: AcademicClass;
}

export function ClassGradesTab({ klass }: ClassGradesTabProps) {
  const { role, can } = useAuth();
  const isStudent = role === 'mahasiswa';
  const canWrite = can('grades.write');
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);

  const [compositionOpen, setCompositionOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [historyTarget, setHistoryTarget] = useState<{
    enrollmentId: number;
    studentName: string;
    classLabel: string;
  } | null>(null);

  const gradesQuery = useQuery({
    queryKey: queryKeys.grades.list({ class_id: klass.id }),
    queryFn: () => gradeService.list({ class_id: klass.id }),
  });

  const fallbackComponentsQuery = useQuery({
    queryKey: queryKeys.grades.components(klass.id),
    queryFn: () => gradeService.getClassComponents(klass.id),
    enabled:
      Boolean(gradesQuery.data) && !gradesQuery.data?.meta.components?.[String(klass.id)],
  });

  const rows: GradeRow[] = gradesQuery.data?.data ?? [];
  const components: GradeComponent[] =
    gradesQuery.data?.meta.components?.[String(klass.id)] ??
    fallbackComponentsQuery.data ??
    [];

  // Penyimpanan draft input teks per `${enrollment_id}:${component_id}`
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setDrafts({});
  }, [gradesQuery.dataUpdatedAt]);

  const editableComponents = useMemo(
    () => components.filter((c) => !c.from_assignments),
    [components],
  );

  const rowEvaluations = useMemo(() => {
    return rows.map((row) => {
      const changedScores: Array<{ component_id: number; score: number | null }> = [];
      let rowInvalid = false;

      for (const comp of editableComponents) {
        const key = `${row.enrollment_id}:${comp.id}`;
        const before = row.scores[String(comp.id)] ?? null;
        if (!(key in drafts)) continue;

        const raw = drafts[key] ?? '';
        const parsed = parseLocaleDecimal(raw);
        if (parsed !== null && (Number.isNaN(parsed) || parsed < 0 || parsed > 100)) {
          rowInvalid = true;
          continue;
        }
        if (parsed !== before) {
          changedScores.push({ component_id: comp.id, score: parsed });
        }
      }

      return {
        row,
        changedScores,
        isDirty: changedScores.length > 0 || rowInvalid,
        isValid: !rowInvalid,
      };
    });
  }, [rows, editableComponents, drafts]);

  const dirtyRows = rowEvaluations.filter((item) => item.changedScores.length > 0);
  const hasInvalid = rowEvaluations.some((item) => !item.isValid);
  const hasUnsaved = dirtyRows.length > 0 || hasInvalid;

  useEffect(() => {
    if (!hasUnsaved) return undefined;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsaved]);

  const saveGradesMutation = useMutation({
    mutationFn: () =>
      gradeService.saveClassGrades(klass.id, {
        items: dirtyRows.map((item) => ({
          enrollment_id: item.row.enrollment_id,
          scores: item.changedScores,
        })),
      }),
    onSuccess: async (_, __, ___) => {
      const changedCount = dirtyRows.length;
      setDrafts({});
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.grades.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.alerts.all }),
      ]);
      pushToast({
        title: `Nilai ${changedCount} peserta disimpan dan nilai akhir dihitung.`,
        variant: 'success',
      });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal menyimpan nilai',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const handleExport = async (format: ExportFormat) => {
    setExportingFormat(format);
    try {
      await gradeService.exportClassGradesReport(klass.id, format);
      pushToast({ title: 'Laporan nilai diunduh.', variant: 'success' });
    } catch (error) {
      pushToast({
        title: 'Gagal mengunduh laporan nilai',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setExportingFormat(null);
    }
  };

  if (gradesQuery.isLoading) {
    return <PageSkeleton />;
  }

  if (gradesQuery.isError) {
    return (
      <ErrorState
        error={gradesQuery.error}
        onRetry={() => {
          void gradesQuery.refetch();
        }}
      />
    );
  }

  // Perspektif Mahasiswa: Rincian Nilai Pribadi
  if (isStudent) {
    const own = rows[0];
    if (!own) {
      return (
        <Card>
          <EmptyState title="Belum ada nilai" />
        </Card>
      );
    }

    return (
      <>
        <Card padded className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-medium text-ink-muted">Nilai akhir</span>
              <strong className="font-display text-2xl font-bold text-ink tabular-nums">
                {own.final_score === null
                  ? 'Belum lengkap'
                  : `${formatNumber(own.final_score)} (${own.letter})`}
              </strong>
            </div>
            <PassStatusBadge isPassed={own.is_passed} />
          </div>

          {own.missing.length > 0 && (
            <Notice variant="info">
              Belum dinilai: {own.missing.join(', ')}. {formatNumber(own.assessed)}% bobot sudah
              dinilai.
            </Notice>
          )}

          {components.length > 0 && <WeightDistributionBar parts={components} />}

          <ul className="divide-y divide-line">
            {components.map((part) => {
              const val = own.scores[String(part.id)] ?? null;
              return (
                <li
                  key={part.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <strong className="block text-sm font-semibold text-ink">{part.name}</strong>
                    <span className="text-xs text-ink-muted">
                      Bobot {formatNumber(part.weight)}%
                      {part.from_assignments ? ', dihitung dari tugas' : ''}
                    </span>
                  </div>
                  <strong className="text-sm font-bold text-ink tabular-nums">
                    {val === null ? 'Belum ada' : formatNumber(val)}
                  </strong>
                </li>
              );
            })}
          </ul>

          <div>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<History className="h-4 w-4" />}
              onClick={() =>
                setHistoryTarget({
                  enrollmentId: own.enrollment_id,
                  studentName: own.name,
                  classLabel: klass.label,
                })
              }
            >
              Riwayat nilai
            </Button>
          </div>
        </Card>

        <GradeHistoryModal target={historyTarget} onClose={() => setHistoryTarget(null)} />
      </>
    );
  }

  // Perspektif Dosen & Administrator: Komposisi + Lembar Nilai Massal
  const statusBarMessage = hasInvalid
    ? 'Perbaiki nilai yang ditandai. Rentang nilai 0 sampai 100.'
    : dirtyRows.length > 0
      ? `${dirtyRows.length} peserta berubah dan belum disimpan.`
      : 'Tidak ada perubahan.';

  return (
    <div className="space-y-5">
      <Card padded className="space-y-4">
        <CardHeader
          title="Komposisi nilai"
          action={
            canWrite ? (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                onClick={() => setCompositionOpen(true)}
              >
                Atur komposisi
              </Button>
            ) : undefined
          }
          className="mb-0"
        />
        {components.length > 0 && <WeightDistributionBar parts={components} />}
        <p className="text-xs text-ink-muted">
          Nilai akhir = jumlah nilai komponen × bobotnya. Nilai yang belum ada tidak dianggap nol,
          jadi nilai akhir muncul setelah semua komponen lengkap.
        </p>
      </Card>

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            title="Belum ada peserta"
            description="Nilai bisa diisi setelah kelas memiliki peserta."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              {canWrite && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Upload className="h-3.5 w-3.5" />}
                  onClick={() => setImportOpen(true)}
                >
                  Isi dari berkas
                </Button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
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

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-line bg-sunken/80">
                  <th className="px-4 py-3 text-left text-xs font-semibold text-ink-muted">
                    Nama
                  </th>
                  {components.map((part) => (
                    <th
                      key={part.id}
                      className="px-3 py-3 text-right text-xs font-semibold text-ink-muted"
                    >
                      <div>{part.name}</div>
                      <div className="font-normal text-[11px]">
                        {formatNumber(part.weight)}%
                        {part.from_assignments ? ', dari tugas' : ''}
                      </div>
                    </th>
                  ))}
                  <th className="px-3 py-3 text-right text-xs font-semibold text-ink-muted">
                    Nilai akhir
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-semibold text-ink-muted">
                    Huruf
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-semibold text-ink-muted">
                    Status
                  </th>
                  <th className="px-3 py-3 text-right text-xs font-semibold text-ink-muted">
                    <span className="sr-only">Tindakan</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rowEvaluations.map(({ row, isDirty }) => (
                  <tr key={row.enrollment_id} className="hover:bg-sunken/45">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={row.name} photo={row.photo} size="sm" />
                        <div className="min-w-0">
                          <Link
                            to={`/mahasiswa/${row.student_id}`}
                            className="block truncate font-semibold text-ink hover:text-brand hover:underline"
                          >
                            {row.name}
                          </Link>
                          <span className="block font-mono text-xs text-ink-muted">
                            {row.nim}
                          </span>
                        </div>
                      </div>
                    </td>

                    {components.map((part) => {
                      const before = row.scores[String(part.id)] ?? null;
                      if (part.from_assignments || !canWrite) {
                        return (
                          <td
                            key={part.id}
                            title={part.from_assignments ? 'Dihitung dari tugas' : undefined}
                            className="px-3 py-3 text-right tabular-nums text-ink-muted"
                          >
                            {formatNumber(before)}
                          </td>
                        );
                      }

                      const key = `${row.enrollment_id}:${part.id}`;
                      const textValue =
                        key in drafts
                          ? (drafts[key] ?? '')
                          : before === null
                            ? ''
                            : String(before).replace('.', ',');
                      const parsed = parseLocaleDecimal(textValue);
                      const invalid =
                        parsed !== null && (Number.isNaN(parsed) || parsed < 0 || parsed > 100);

                      return (
                        <td key={part.id} className="px-3 py-2.5 text-right">
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`${part.name} ${row.name}`}
                            aria-invalid={invalid || undefined}
                            value={textValue}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [key]: e.target.value,
                              }))
                            }
                            className={cn(
                              'w-20 rounded-lg border bg-elevated px-2.5 py-1.5 text-right text-sm tabular-nums text-ink',
                              invalid
                                ? 'border-red-500 bg-danger-soft/40'
                                : 'border-line-strong focus:border-brand',
                            )}
                          />
                        </td>
                      );
                    })}

                    <td className="px-3 py-3 text-right font-bold tabular-nums text-ink">
                      {isDirty ? '…' : formatNumber(row.final_score)}
                    </td>
                    <td className="px-3 py-3 text-ink">
                      {isDirty ? '-' : (row.letter ?? '-')}
                    </td>
                    <td className="px-3 py-3">
                      {isDirty ? (
                        <span className="text-xs text-ink-muted">Belum disimpan</span>
                      ) : (
                        <PassStatusBadge isPassed={row.is_passed} />
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Riwayat nilai ${row.name}`}
                        title="Riwayat nilai"
                        onClick={() =>
                          setHistoryTarget({
                            enrollmentId: row.enrollment_id,
                            studentName: row.name,
                            classLabel: klass.label,
                          })
                        }
                      >
                        <History className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {canWrite && (
            <UnsavedSaveBar
              statusText={statusBarMessage}
              submitLabel="Simpan nilai"
              disabled={dirtyRows.length === 0 || hasInvalid}
              isLoading={saveGradesMutation.isPending}
              onSave={() => saveGradesMutation.mutate()}
            />
          )}
        </Card>
      )}

      {canWrite && (
        <>
          <GradeCompositionModal
            open={compositionOpen}
            onClose={() => setCompositionOpen(false)}
            classInfo={{ id: klass.id, label: klass.label }}
            initialComponents={components}
          />
          <ClassFileImportModal
            open={importOpen}
            onClose={() => setImportOpen(false)}
            kind="nilai"
            classInfo={{ id: klass.id, label: klass.label }}
            onCommitted={() => {
              void queryClient.invalidateQueries({ queryKey: queryKeys.grades.all });
              void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
            }}
          />
        </>
      )}

      <GradeHistoryModal target={historyTarget} onClose={() => setHistoryTarget(null)} />
    </div>
  );
}
