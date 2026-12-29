import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, UserMinus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { Avatar } from '@/components/ui/Avatar';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { classService } from '@/services/classService';
import { queryKeys } from '@/services/queryKeys';
import { useToastStore } from '@/stores/toastStore';
import type { AcademicClass, EnrollmentMember, Student } from '@/types/domain';

function EnrollCandidatesModal({
  open,
  onClose,
  klass,
}: {
  open: boolean;
  onClose: () => void;
  klass: AcademicClass;
}) {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [chosenIds, setChosenIds] = useState<Set<number>>(new Set());

  const params = {
    class_id: klass.id,
    page,
    per_page: 8,
    q: debouncedSearch,
  };

  const candidatesQuery = useQuery({
    queryKey: queryKeys.enrollments.candidates(params),
    queryFn: () => classService.listCandidates(params),
    enabled: open,
  });

  const handleClose = () => {
    setChosenIds(new Set());
    setPage(1);
    setSearch('');
    onClose();
  };

  const enrollMutation = useMutation({
    mutationFn: () => classService.enrollStudents(klass.id, Array.from(chosenIds)),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.enrollments.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.classes.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.grades.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.attendance.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      pushToast({ title: `${res.enrolled} mahasiswa didaftarkan.`, variant: 'success' });
      handleClose();
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal mendaftarkan peserta',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const toggleCandidate = (studentId: number, checked: boolean) => {
    setChosenIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(studentId);
      else next.delete(studentId);
      return next;
    });
  };

  const columns: ReadonlyArray<DataTableColumn<Student>> = [
    {
      id: 'pick',
      header: 'Pilih',
      cell: (row) => (
        <input
          type="checkbox"
          aria-label={`Pilih ${row.name}`}
          checked={chosenIds.has(row.id)}
          onChange={(e) => toggleCandidate(row.id, e.target.checked)}
          className="h-4 w-4 cursor-pointer rounded border-line-strong accent-emerald-600"
        />
      ),
    },
    {
      id: 'name',
      header: 'Nama',
      isLead: true,
      cell: (row) => <strong className="font-semibold text-ink">{row.name}</strong>,
    },
    {
      id: 'nim',
      header: 'NIM',
      cell: (row) => <span className="font-mono text-xs">{row.nim}</span>,
    },
    {
      id: 'program',
      header: 'Program studi',
      cell: (row) => row.program,
    },
  ];

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={`Daftarkan ke ${klass.label}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={enrollMutation.isPending}>
            Batal
          </Button>
          <Button
            variant="brand"
            disabled={chosenIds.size === 0}
            isLoading={enrollMutation.isPending}
            onClick={() => enrollMutation.mutate()}
          >
            {chosenIds.size > 0 ? `Daftarkan ${chosenIds.size} mahasiswa` : 'Daftarkan'}
          </Button>
        </>
      }
    >
      <DataTable
        data={candidatesQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        isLoading={candidatesQuery.isLoading}
        isFetching={candidatesQuery.isFetching}
        error={candidatesQuery.error}
        onRetry={() => {
          void candidatesQuery.refetch();
        }}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Cari NIM atau nama"
        meta={candidatesQuery.data?.meta}
        onPageChange={setPage}
        emptyTitle="Tidak ada kandidat"
        emptyDescription="Semua mahasiswa aktif sudah mengambil mata kuliah ini."
      />
    </Modal>
  );
}

export function ClassMembersTab({ klass }: { klass: AcademicClass }) {
  const { can } = useAuth();
  const canEnroll = can('enrollments.write');
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);

  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('name');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<EnrollmentMember | null>(null);

  const params = {
    class_id: klass.id,
    page,
    per_page: 50,
    sort,
    q: debouncedSearch,
  };

  const membersQuery = useQuery({
    queryKey: queryKeys.enrollments.list(params),
    queryFn: () => classService.listEnrollments(params),
  });

  const removeMutation = useMutation({
    mutationFn: (enrollmentId: number) => classService.removeEnrollment(enrollmentId),
    onSuccess: async () => {
      const removedName = removeTarget?.name ?? 'Peserta';
      setRemoveTarget(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.enrollments.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.classes.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.grades.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.attendance.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      pushToast({ title: `${removedName} dikeluarkan.`, variant: 'success' });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal mengeluarkan peserta',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const columns: ReadonlyArray<DataTableColumn<EnrollmentMember>> = [
    {
      id: 'name',
      header: 'Nama',
      sortKey: 'name',
      isLead: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar name={row.name} photo={row.photo} size="sm" />
          <div className="min-w-0">
            <Link
              to={`/mahasiswa/${row.student_id}`}
              className="block truncate font-semibold text-ink hover:text-brand hover:underline"
            >
              {row.name}
            </Link>
            <span className="block font-mono text-xs text-ink-muted">{row.nim}</span>
          </div>
        </div>
      ),
    },
    {
      id: 'entry_year',
      header: 'Angkatan',
      numeric: true,
      cell: (row) => row.entry_year,
    },
    {
      id: 'program',
      header: 'Program studi',
      cell: (row) => row.program,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
  ];

  return (
    <div className="space-y-4">
      <DataTable
        data={membersQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        isLoading={membersQuery.isLoading}
        isFetching={membersQuery.isFetching}
        error={membersQuery.error}
        onRetry={() => {
          void membersQuery.refetch();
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
        searchPlaceholder="Cari NIM atau nama"
        toolbarActions={
          canEnroll ? (
            <Button
              variant="brand"
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setEnrollOpen(true)}
            >
              Daftarkan mahasiswa
            </Button>
          ) : undefined
        }
        meta={membersQuery.data?.meta}
        onPageChange={setPage}
        emptyTitle="Belum ada peserta"
        emptyDescription={canEnroll ? 'Daftarkan mahasiswa ke kelas ini.' : undefined}
        renderActions={
          canEnroll
            ? (row) => (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Keluarkan ${row.name}`}
                  leftIcon={<UserMinus className="h-3.5 w-3.5" />}
                  onClick={() => setRemoveTarget(row)}
                >
                  Keluarkan
                </Button>
              )
            : undefined
        }
      />

      {canEnroll && (
        <>
          <EnrollCandidatesModal
            open={enrollOpen}
            onClose={() => setEnrollOpen(false)}
            klass={klass}
          />
          <ConfirmDialog
            open={Boolean(removeTarget)}
            onClose={() => setRemoveTarget(null)}
            onConfirm={() => {
              if (removeTarget) removeMutation.mutate(removeTarget.id);
            }}
            isLoading={removeMutation.isPending}
            title="Keluarkan peserta"
            message={
              removeTarget
                ? `${removeTarget.name} akan dikeluarkan dari ${klass.label}.`
                : ''
            }
            confirmLabel="Keluarkan peserta"
          />
        </>
      )}
    </div>
  );
}
