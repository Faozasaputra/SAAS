import { useQuery } from '@tanstack/react-query';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { classService } from '@/services/classService';
import { queryKeys } from '@/services/queryKeys';
import type { AcademicClass, Assignment, AssignmentKind, AssignmentStatus } from '@/types/domain';
import { describeDueCountdown } from '@/utils/due';
import { formatNumber } from '@/utils/format';

export const ASSIGNMENT_KIND_OPTIONS: ReadonlyArray<{ value: AssignmentKind; label: string }> = [
  { value: 'tugas', label: 'Tugas' },
  { value: 'kuis', label: 'Kuis' },
  { value: 'praktikum', label: 'Praktikum' },
  { value: 'proyek', label: 'Proyek' },
  { value: 'presentasi', label: 'Presentasi' },
];

export const ASSIGNMENT_KIND_LABELS: Record<AssignmentKind, string> = {
  tugas: 'Tugas',
  kuis: 'Kuis',
  praktikum: 'Praktikum',
  proyek: 'Proyek',
  presentasi: 'Presentasi',
};

export const ASSIGNMENT_STATUS_OPTIONS: ReadonlyArray<{
  value: AssignmentStatus;
  label: string;
  shortLabel: string;
}> = [
  { value: 'draf', label: 'Draf, belum terlihat mahasiswa', shortLabel: 'Draf' },
  { value: 'aktif', label: 'Aktif, menerima pengumpulan', shortLabel: 'Aktif' },
  { value: 'ditutup', label: 'Ditutup', shortLabel: 'Ditutup' },
];

export function StudentAssignmentStatusBadge({ assignment }: { assignment: Assignment }) {
  const sub = assignment.submission;
  if (sub?.score !== null && sub?.score !== undefined) {
    return <Badge variant="success">Nilai {formatNumber(sub.score)}</Badge>;
  }
  if (sub?.submitted_at) {
    return (
      <Badge variant={sub.late ? 'warning' : 'success'}>
        {sub.late ? 'Dikumpulkan terlambat' : 'Dikumpulkan'}
      </Badge>
    );
  }
  if (assignment.status === 'aktif') {
    const due = describeDueCountdown(assignment.due_at);
    return <Badge variant={due.variant}>{due.label}</Badge>;
  }
  return <StatusBadge status="ditutup" />;
}

export interface ClassPickerModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  onPick: (klass: AcademicClass) => void;
}

export function ClassPickerModal({
  open,
  onClose,
  title = 'Pilih kelas untuk tugas baru',
  onPick,
}: ClassPickerModalProps) {
  const classesQuery = useQuery({
    queryKey: queryKeys.classes.list({ active: true, per_page: 100 }),
    queryFn: () => classService.listActiveAll(),
    enabled: open,
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="md"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Batal
        </Button>
      }
    >
      {classesQuery.isLoading ? (
        <div className="space-y-2.5 py-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : classesQuery.isError ? (
        <ErrorState
          error={classesQuery.error}
          onRetry={() => {
            void classesQuery.refetch();
          }}
        />
      ) : classesQuery.data && classesQuery.data.length > 0 ? (
        <ul className="divide-y divide-line">
          {classesQuery.data.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 flex-1">
                <strong className="block truncate text-sm font-semibold text-ink">
                  {item.label}
                </strong>
                <span className="mt-0.5 block text-xs text-ink-muted">
                  {[item.schedule, `${item.members} peserta`].filter(Boolean).join(', ')}
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                aria-label={`Pilih ${item.label}`}
                onClick={() => {
                  onClose();
                  onPick(item);
                }}
              >
                Pilih
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title="Belum ada kelas di semester aktif"
          description="Tambahkan kelas terlebih dahulu pada menu Kelas."
          className="py-6"
        />
      )}
    </Modal>
  );
}
