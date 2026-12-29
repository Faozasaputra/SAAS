import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, ExternalLink, Eye, Pencil } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DropZone } from '@/components/forms/DropZone';
import { UnsavedSaveBar } from '@/components/forms/UnsavedSaveBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, FactsList, Notice } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Textarea } from '@/components/ui/Textarea';
import { AssignmentFormModal } from '@/features/assignments/AssignmentFormModal';
import {
  ASSIGNMENT_KIND_LABELS,
  StudentAssignmentStatusBadge,
} from '@/features/assignments/assignmentHelpers';
import { useAuth } from '@/hooks/useAuth';
import { assignmentService } from '@/services/assignmentService';
import { ApiError } from '@/services/errorHandler';
import { queryKeys } from '@/services/queryKeys';
import { useToastStore } from '@/stores/toastStore';
import type {
  Assignment,
  AssignmentSubmissionMember,
  Submission,
} from '@/types/domain';
import { triggerStudentCelebration } from '@/utils/celebrate';
import { cn } from '@/utils/cn';
import { formatDateTime, formatNumber, parseLocaleDecimal } from '@/utils/format';

function SubmissionContentPreview({ submission }: { submission: Submission }) {
  const pushToast = useToastStore((s) => s.pushToast);
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      await assignmentService.downloadSubmissionFile(
        submission.id,
        submission.file_name ?? 'lampiran-tugas',
      );
    } catch (error) {
      pushToast({
        title: 'Gagal mengunduh lampiran',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="space-y-3">
      {submission.answer && (
        <p className="whitespace-pre-line rounded-xl border border-line bg-sunken/50 p-3.5 text-sm leading-relaxed text-ink">
          {submission.answer}
        </p>
      )}
      {submission.link && (
        <p className="text-sm">
          <a
            href={submission.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 break-all font-semibold text-brand hover:underline"
          >
            {submission.link}
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </p>
      )}
      {submission.file_name && (
        <div>
          <Button
            variant="secondary"
            size="sm"
            isLoading={isDownloading}
            aria-label={`Unduh ${submission.file_name}`}
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={() => void handleDownload()}
          >
            {submission.file_name}
          </Button>
        </div>
      )}
    </div>
  );
}

function StudentSubmissionWorkspace({ assignment }: { assignment: Assignment }) {
  const { role } = useAuth();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);
  const submitBtnRef = useRef<HTMLButtonElement | null>(null);

  const existing = assignment.submission ?? null;
  const isGraded = existing?.score !== null && existing?.score !== undefined;
  const isPastDue = new Date(assignment.due_at).getTime() < Date.now();
  const isOpenForSubmit =
    assignment.status === 'aktif' && !isGraded && (!isPastDue || assignment.allow_late);

  const [answer, setAnswer] = useState(existing?.answer ?? '');
  const [link, setLink] = useState(existing?.link ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setAnswer(existing?.answer ?? '');
    setLink(existing?.link ?? '');
    setFile(null);
  }, [existing?.id, existing?.submitted_at]); // eslint-disable-line react-hooks/exhaustive-deps

  const submitMutation = useMutation({
    mutationFn: () =>
      assignmentService.submitStudentWork(assignment.id, {
        answer,
        link: link.trim(),
        file,
      }),
    onSuccess: async () => {
      triggerStudentCelebration(submitBtnRef.current, role);
      setFile(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.assignments.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      pushToast({ title: 'Pengumpulan tugas disimpan.', variant: 'success' });
    },
    onError: (error) => {
      const msg =
        error instanceof ApiError
          ? (error.firstFieldMessage ?? error.message)
          : 'Gagal mengirim pengumpulan tugas.';
      setErrorMessage(msg);
    },
  });

  return (
    <div className="space-y-6">
      {existing && (
        <Card padded className="space-y-4">
          <CardHeader
            title={isGraded ? `Nilai ${formatNumber(existing.score)}` : 'Pengumpulan Anda'}
            description={
              existing.submitted_at
                ? `Dikumpulkan ${formatDateTime(existing.submitted_at)}${existing.late ? ', terlambat' : ''}`
                : undefined
            }
            className="mb-0"
          />
          {existing.feedback && (
            <Notice variant="success">
              <strong className="block text-xs font-bold uppercase tracking-wide">
                Feedback dosen
              </strong>
              <span className="mt-1 block whitespace-pre-line">{existing.feedback}</span>
            </Notice>
          )}
          <SubmissionContentPreview submission={existing} />
        </Card>
      )}

      {!isOpenForSubmit ? (
        !existing ? (
          <Card>
            <EmptyState
              title={isGraded ? 'Tugas sudah dinilai' : 'Pengumpulan ditutup'}
              description="Hubungi dosen bila Anda perlu mengumpulkan."
            />
          </Card>
        ) : null
      ) : (
        <Card padded className="space-y-4">
          <h2 className="font-display text-base font-bold text-ink">
            {existing ? 'Ganti pengumpulan' : 'Kumpulkan tugas'}
          </h2>

          {isPastDue && (
            <Notice variant="warning">
              Batas waktu sudah lewat. Pengumpulan akan ditandai terlambat.
            </Notice>
          )}

          {errorMessage && (
            <Notice variant="danger" role="alert">
              {errorMessage}
            </Notice>
          )}

          <Textarea
            label="Jawaban"
            rows={5}
            maxLength={10000}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
          />

          <Input
            label="Tautan"
            type="url"
            maxLength={500}
            placeholder="https://"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-ink">Berkas</span>
            <DropZone
              accept=".pdf,.docx,.xlsx,.pptx,.zip,.jpg,.jpeg,.png,.txt,.py,.sql"
              hint="PDF, Word, Excel, PowerPoint, ZIP, gambar, atau teks. Maksimal 10 MB."
              selectedFileName={
                file?.name ?? (existing?.file_name ? `${existing.file_name} (tersimpan)` : null)
              }
              disabled={submitMutation.isPending}
              onFileSelect={(chosen) => setFile(chosen)}
            />
          </div>

          <div>
            <Button
              ref={submitBtnRef}
              variant="brand"
              isLoading={submitMutation.isPending}
              onClick={() => {
                setErrorMessage(null);
                submitMutation.mutate();
              }}
            >
              {existing ? 'Perbarui pengumpulan' : 'Kumpulkan tugas'}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

type ReviewFilterKind = '' | 'menunggu' | 'dinilai' | 'kosong';

function classifyMember(row: AssignmentSubmissionMember): Exclude<ReviewFilterKind, ''> {
  const sub = row.submission;
  if (sub?.score !== null && sub?.score !== undefined) return 'dinilai';
  if (sub?.submitted_at) return 'menunggu';
  return 'kosong';
}

function StaffSubmissionReviewSection({ assignment }: { assignment: Assignment }) {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);

  const [filter, setFilter] = useState<ReviewFilterKind>('');
  const [previewTarget, setPreviewTarget] = useState<{
    name: string;
    submission: Submission;
  } | null>(null);
  const [drafts, setDrafts] = useState<
    Record<number, { scoreText: string; feedback: string }>
  >({});

  const submissionsQuery = useQuery({
    queryKey: queryKeys.assignments.submissions(assignment.id),
    queryFn: () => assignmentService.listSubmissions(assignment.id),
  });

  useEffect(() => {
    setDrafts({});
  }, [submissionsQuery.dataUpdatedAt]);

  const rows = submissionsQuery.data ?? [];

  const evaluatedRows = useMemo(() => {
    return rows.map((row) => {
      const beforeScore = row.submission?.score ?? null;
      const beforeFeedback = row.submission?.feedback ?? '';
      const draft = drafts[row.enrollment_id];

      const scoreText =
        draft !== undefined
          ? draft.scoreText
          : beforeScore === null
            ? ''
            : String(beforeScore).replace('.', ',');
      const feedback = draft !== undefined ? draft.feedback : beforeFeedback;

      const parsedScore = parseLocaleDecimal(scoreText);
      const valid =
        parsedScore === null ||
        (!Number.isNaN(parsedScore) && parsedScore >= 0 && parsedScore <= 100);
      const changed =
        valid &&
        (parsedScore !== beforeScore || feedback.trim() !== beforeFeedback.trim());

      return {
        row,
        scoreText,
        feedback,
        parsedScore,
        valid,
        changed,
      };
    });
  }, [rows, drafts]);

  const changedItems = evaluatedRows.filter((item) => item.changed);
  const hasInvalid = evaluatedRows.some((item) => !item.valid);

  const saveScoresMutation = useMutation({
    mutationFn: () =>
      assignmentService.saveScores(assignment.id, {
        items: changedItems.map((item) => ({
          enrollment_id: item.row.enrollment_id,
          score: item.parsedScore,
          feedback: item.feedback.trim() || null,
        })),
      }),
    onSuccess: async () => {
      const savedCount = changedItems.length;
      setDrafts({});
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.assignments.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.grades.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.alerts.all }),
      ]);
      pushToast({
        title: `${savedCount} penilaian disimpan.`,
        description: assignment.component_id
          ? 'Nilai akhir ikut dihitung ulang.'
          : undefined,
        variant: 'success',
      });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal menyimpan penilaian',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  if (submissionsQuery.isLoading) {
    return <PageSkeleton />;
  }

  if (submissionsQuery.isError) {
    return (
      <ErrorState
        error={submissionsQuery.error}
        onRetry={() => {
          void submissionsQuery.refetch();
        }}
      />
    );
  }

  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState title="Kelas ini belum memiliki peserta" />
      </Card>
    );
  }

  const countBy = (kind: Exclude<ReviewFilterKind, ''>) =>
    rows.filter((r) => classifyMember(r) === kind).length;

  const visibleRows = evaluatedRows.filter(
    (item) => !filter || classifyMember(item.row) === filter,
  );

  const statusText = hasInvalid
    ? 'Rentang nilai 0 sampai 100.'
    : changedItems.length > 0
      ? `${changedItems.length} peserta berubah dan belum disimpan.`
      : 'Tidak ada perubahan.';

  return (
    <>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <h2 className="font-display text-base font-bold text-ink">Pengumpulan</h2>
          <select
            aria-label="Filter pengumpulan"
            value={filter}
            onChange={(e) => setFilter(e.target.value as ReviewFilterKind)}
            className="min-h-10 rounded-lg border border-line-strong bg-elevated px-3 py-2 text-sm text-ink"
          >
            <option value="">Semua peserta ({rows.length})</option>
            <option value="menunggu">Perlu dinilai ({countBy('menunggu')})</option>
            <option value="dinilai">Sudah dinilai ({countBy('dinilai')})</option>
            <option value="kosong">Belum mengumpulkan ({countBy('kosong')})</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line bg-sunken/80">
                <th className="px-4 py-3 text-left text-xs font-semibold text-ink-muted">
                  Mahasiswa
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-ink-muted">
                  Pengumpulan
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-ink-muted">
                  Nilai
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-ink-muted">
                  Feedback
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visibleRows.map(({ row, scoreText, feedback, valid }) => {
                const sub = row.submission;
                return (
                  <tr key={row.enrollment_id} className="hover:bg-sunken/45">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={row.name} photo={row.photo} size="sm" />
                        <div className="min-w-0">
                          <strong className="block truncate font-semibold text-ink">
                            {row.name}
                          </strong>
                          <span className="block font-mono text-xs text-ink-muted">
                            {row.nim}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      {sub?.submitted_at ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-ink">
                            {formatDateTime(sub.submitted_at)}
                          </span>
                          {sub.late && <Badge variant="warning">Terlambat</Badge>}
                          <Button
                            variant="secondary"
                            size="sm"
                            aria-label={`Lihat pengumpulan ${row.name}`}
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                            onClick={() =>
                              setPreviewTarget({ name: row.name, submission: sub })
                            }
                          >
                            Lihat
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-ink-muted">Belum mengumpulkan</span>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Nilai ${row.name}`}
                        aria-invalid={!valid || undefined}
                        value={scoreText}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [row.enrollment_id]: {
                              scoreText: e.target.value,
                              feedback,
                            },
                          }))
                        }
                        className={cn(
                          'w-20 rounded-lg border bg-elevated px-2.5 py-1.5 text-right text-sm tabular-nums text-ink',
                          !valid
                            ? 'border-red-500 bg-danger-soft/40'
                            : 'border-line-strong focus:border-brand',
                        )}
                      />
                    </td>

                    <td className="px-4 py-3">
                      <input
                        type="text"
                        maxLength={1000}
                        placeholder="Tulis feedback"
                        aria-label={`Feedback ${row.name}`}
                        value={feedback}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [row.enrollment_id]: {
                              scoreText,
                              feedback: e.target.value,
                            },
                          }))
                        }
                        className="min-h-9 w-full min-w-[200px] rounded-lg border border-line-strong bg-elevated px-3 py-1.5 text-xs text-ink"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <UnsavedSaveBar
          statusText={statusText}
          submitLabel="Simpan penilaian"
          disabled={changedItems.length === 0 || hasInvalid}
          isLoading={saveScoresMutation.isPending}
          onSave={() => saveScoresMutation.mutate()}
        />
      </Card>

      <Modal
        open={Boolean(previewTarget)}
        onClose={() => setPreviewTarget(null)}
        title={previewTarget ? `Pengumpulan ${previewTarget.name}` : 'Pengumpulan'}
        size="md"
        footer={
          <Button variant="secondary" onClick={() => setPreviewTarget(null)}>
            Tutup
          </Button>
        }
      >
        {previewTarget && (
          <SubmissionContentPreview submission={previewTarget.submission} />
        )}
      </Modal>
    </>
  );
}

export default function AssignmentDetailPage() {
  const { assignmentId } = useParams();
  const numericId = Number(assignmentId);
  const { role, can } = useAuth();
  const isStudent = role === 'mahasiswa';
  const canWrite = can('assignments.write');
  const [editOpen, setEditOpen] = useState(false);

  const detailQuery = useQuery({
    queryKey: queryKeys.assignments.detail(numericId),
    queryFn: () => assignmentService.getDetail(numericId),
    enabled: Number.isFinite(numericId) && numericId > 0,
  });

  if (detailQuery.isLoading) {
    return <PageSkeleton />;
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <ErrorState
        title="Gagal memuat detail tugas"
        error={detailQuery.error}
        onRetry={() => {
          void detailQuery.refetch();
        }}
      />
    );
  }

  const data = detailQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.title}
        description={
          <>
            <Link to={`/kelas/${data.class_id}#tugas`} className="text-brand hover:underline">
              {data.class_label}
            </Link>
            , pertemuan {data.meeting_number}
          </>
        }
        actions={
          !isStudent && canWrite ? (
            <Button
              variant="secondary"
              leftIcon={<Pencil className="h-4 w-4" />}
              onClick={() => setEditOpen(true)}
            >
              Ubah tugas
            </Button>
          ) : undefined
        }
      />

      <Card padded className="space-y-4">
        <FactsList
          items={[
            ['Jenis', ASSIGNMENT_KIND_LABELS[data.kind]],
            [
              'Batas waktu',
              `${formatDateTime(data.due_at)}${data.allow_late ? '' : ', tidak bisa terlambat'}`,
            ],
            [
              'Bobot',
              data.component_id
                ? `${formatNumber(data.weight)}% nilai akhir, komponen ${data.component_name}`
                : 'Latihan tanpa bobot',
            ],
            [
              'Status',
              isStudent ? (
                <StudentAssignmentStatusBadge key="st" assignment={data} />
              ) : (
                <StatusBadge key="st" status={data.status} />
              ),
            ],
          ]}
        />

        {data.description && (
          <p className="whitespace-pre-line border-t border-line pt-4 text-sm leading-relaxed text-ink">
            {data.description}
          </p>
        )}
      </Card>

      {isStudent ? (
        <StudentSubmissionWorkspace assignment={data} />
      ) : (
        <StaffSubmissionReviewSection assignment={data} />
      )}

      {!isStudent && canWrite && (
        <AssignmentFormModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          classInfo={{ id: data.class_id, label: data.class_label }}
          editingAssignment={data}
        />
      )}
    </div>
  );
}
