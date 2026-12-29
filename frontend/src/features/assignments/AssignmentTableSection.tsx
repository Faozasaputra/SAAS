import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { assignmentService } from '@/services/assignmentService';
import { queryKeys } from '@/services/queryKeys';
import { useToastStore } from '@/stores/toastStore';
import type { Assignment, AssignmentStatus } from '@/types/domain';
import { formatDateTime, formatNumber } from '@/utils/format';
import { AssignmentFormModal } from './AssignmentFormModal';
import {
  ASSIGNMENT_KIND_LABELS,
  ASSIGNMENT_STATUS_OPTIONS,
  StudentAssignmentStatusBadge,
} from './assignmentHelpers';

export interface AssignmentTableSectionProps {
  classId?: number;
  showClass?: boolean;
  initialTodo?: '' | 'true' | 'false';
}

export function AssignmentTableSection({
  classId,
  showClass = true,
  initialTodo = '',
}: AssignmentTableSectionProps) {
  const { role, can } = useAuth();
  const isStudent = role === 'mahasiswa';
  const canWrite = can('assignments.write');
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);

  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('due_at');
  const [search, setSearch] = useState('');
  const [todoFilter, setTodoFilter] = useState<'' | 'true' | 'false'>(initialTodo);
  const [statusFilter, setStatusFilter] = useState<AssignmentStatus | ''>('');
  const debouncedSearch = useDebounce(search, 250);

  const [editingAssignment, setEditingAssignment] = useState<Assignment | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Assignment | null>(null);

  const params = {
    page,
    per_page: 20,
    sort,
    q: debouncedSearch,
    class_id: classId,
    active: classId ? undefined : true,
    todo: todoFilter,
    status: isStudent ? undefined : statusFilter,
  };

  const assignmentsQuery = useQuery({
    queryKey: queryKeys.assignments.list(params),
    queryFn: () => assignmentService.list(params),
  });

  const deleteMutation = useMutation({
    mutationFn: (assignmentId: number) => assignmentService.remove(assignmentId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.assignments.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.grades.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      setDeleteTarget(null);
      pushToast({ title: 'Tugas dihapus.', variant: 'success' });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal menghapus tugas',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const columns: ReadonlyArray<DataTableColumn<Assignment>> = [
    {
      id: 'title',
      header: 'Tugas',
      sortKey: 'title',
      isLead: true,
      cell: (row) => (
        <div>
          <Link
            to={`/tugas/${row.id}`}
            className="font-semibold text-ink hover:text-brand hover:underline"
          >
            {row.title}
          </Link>
          <span className="mt-0.5 block text-xs text-ink-muted">
            {showClass ? `${row.class_label}, p` : 'P'}ertemuan {row.meeting_number},{' '}
            {ASSIGNMENT_KIND_LABELS[row.kind].toLowerCase()}
          </span>
        </div>
      ),
    },
    {
      id: 'weight',
      header: 'Bobot',
      numeric: true,
      cell: (row) =>
        row.component_id ? (
          <div>
            <span className="font-semibold">{formatNumber(row.weight)}%</span>
            <span className="block text-xs text-ink-muted">{row.component_name}</span>
          </div>
        ) : (
          <span className="text-xs text-ink-muted">Tanpa bobot</span>
        ),
    },
    {
      id: 'due_at',
      header: 'Batas waktu',
      sortKey: 'due_at',
      cell: (row) => formatDateTime(row.due_at),
    },
    {
      id: 'progress',
      header: isStudent ? 'Status' : 'Pengumpulan',
      cell: (row) =>
        isStudent ? (
          <StudentAssignmentStatusBadge assignment={row} />
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium tabular-nums">
              {row.submitted ?? 0} dari {row.members ?? 0}
            </span>
            {(row.waiting ?? 0) > 0 && (
              <Badge variant="warning">{row.waiting} perlu dinilai</Badge>
            )}
          </div>
        ),
    },
    ...(!isStudent
      ? [
          {
            id: 'status',
            header: 'Status',
            cell: (row: Assignment) => <StatusBadge status={row.status} />,
          } satisfies DataTableColumn<Assignment>,
        ]
      : []),
  ];

  const filters = isStudent
    ? [
        {
          name: 'todo',
          label: 'Semua tugas',
          value: todoFilter,
          options: [
            { value: 'true', label: 'Belum dikerjakan' },
            { value: 'false', label: 'Sudah dikumpulkan' },
          ],
          onChange: (val: string) => {
            setTodoFilter(val as '' | 'true' | 'false');
            setPage(1);
          },
        },
      ]
    : [
        {
          name: 'todo',
          label: 'Semua tugas',
          value: todoFilter,
          options: [{ value: 'true', label: 'Perlu dinilai' }],
          onChange: (val: string) => {
            setTodoFilter(val as '' | 'true' | 'false');
            setPage(1);
          },
        },
        {
          name: 'status',
          label: 'Semua status',
          value: statusFilter,
          options: ASSIGNMENT_STATUS_OPTIONS.map((opt) => ({
            value: opt.value,
            label: opt.shortLabel,
          })),
          onChange: (val: string) => {
            setStatusFilter(val as AssignmentStatus | '');
            setPage(1);
          },
        },
      ];

  return (
    <>
      <DataTable
        data={assignmentsQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        isLoading={assignmentsQuery.isLoading}
        isFetching={assignmentsQuery.isFetching}
        error={assignmentsQuery.error}
        onRetry={() => {
          void assignmentsQuery.refetch();
        }}
        sort={sort}
        onSortChange={(next) => {
          setSort(next);
          setPage(1);
        }}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Cari tugas"
        filters={filters}
        meta={assignmentsQuery.data?.meta}
        onPageChange={setPage}
        emptyTitle="Belum ada tugas"
        emptyDescription={
          isStudent
            ? 'Tugas dari dosen akan muncul di sini.'
            : 'Buat tugas pada salah satu pertemuan.'
        }
        renderActions={
          canWrite && !isStudent
            ? (row) => (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Ubah ${row.title}`}
                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                    onClick={() => setEditingAssignment(row)}
                  >
                    Ubah
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Hapus ${row.title}`}
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setDeleteTarget(row)}
                  >
                    Hapus
                  </Button>
                </>
              )
            : undefined
        }
      />

      <AssignmentFormModal
        open={Boolean(editingAssignment)}
        onClose={() => setEditingAssignment(null)}
        classInfo={
          editingAssignment
            ? { id: editingAssignment.class_id, label: editingAssignment.class_label }
            : null
        }
        editingAssignment={editingAssignment}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        isLoading={deleteMutation.isPending}
        title="Hapus tugas"
        message={
          deleteTarget
            ? `${deleteTarget.title} akan dihapus. Tugas yang sudah memiliki pengumpulan tidak bisa dihapus.`
            : ''
        }
        confirmLabel="Hapus tugas"
      />
    </>
  );
}
