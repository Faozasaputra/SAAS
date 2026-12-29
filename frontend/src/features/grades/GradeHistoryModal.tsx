import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { ApiError } from '@/services/errorHandler';
import { gradeService } from '@/services/gradeService';
import { queryKeys } from '@/services/queryKeys';
import type { GradeHistoryItem, GradeSource } from '@/types/domain';
import { formatDateTime, formatNumber } from '@/utils/format';

const SOURCE_LABELS: Record<GradeSource, string> = {
  manual: 'diketik',
  tugas: 'penilaian tugas',
  berkas: 'berkas',
  komposisi: 'perubahan komposisi',
};

export interface GradeHistoryModalProps {
  target: {
    enrollmentId: number;
    studentName: string;
    classLabel?: string;
  } | null;
  onClose: () => void;
}

export function GradeHistoryModal({ target, onClose }: GradeHistoryModalProps) {
  const enrollmentId = target?.enrollmentId ?? 0;
  const query = useQuery<GradeHistoryItem[], ApiError>({
    queryKey: queryKeys.grades.history(enrollmentId),
    queryFn: () => gradeService.getEnrollmentHistory(enrollmentId),
    enabled: Boolean(target),
  });

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={target ? `Riwayat nilai ${target.studentName}` : 'Riwayat nilai'}
      description={target?.classLabel}
      size="md"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Tutup
        </Button>
      }
    >
      {query.isLoading ? (
        <div className="space-y-3 py-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : query.isError ? (
        <ErrorState
          error={query.error}
          onRetry={() => {
            void query.refetch();
          }}
        />
      ) : query.data && query.data.length > 0 ? (
        <ul className="divide-y divide-line">
          {query.data.map((item, idx) => (
            <li
              key={`${item.at ?? idx}-${item.item}-${idx}`}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 flex-1">
                <strong className="block text-sm font-semibold text-ink">{item.item}</strong>
                <span className="mt-0.5 block text-xs text-ink-muted">
                  {item.by}, lewat {SOURCE_LABELS[item.source] ?? item.source},{' '}
                  {formatDateTime(item.at)}
                </span>
              </div>
              <span className="text-sm text-ink tabular-nums">
                {item.old === null ? 'kosong' : formatNumber(item.old)} menjadi{' '}
                <strong className="font-bold">
                  {item.new === null ? 'kosong' : formatNumber(item.new)}
                </strong>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Belum ada perubahan nilai" className="py-6" />
      )}
    </Modal>
  );
}
