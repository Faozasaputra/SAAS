import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { Avatar } from '@/components/ui/Avatar';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ConfirmDialog, Modal, SecretDialog } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { useDebounce } from '@/hooks/useDebounce';
import { ApiError, applyServerErrorsToForm } from '@/services/errorHandler';
import { lecturerService } from '@/services/lecturerService';
import { queryKeys } from '@/services/queryKeys';
import { useToastStore } from '@/stores/toastStore';
import type { Lecturer, LecturerStatus, TemporaryAccountCredentials } from '@/types/domain';

const STATUS_OPTIONS = [
  { value: 'aktif', label: 'Aktif' },
  { value: 'nonaktif', label: 'Nonaktif' },
] as const;

const lecturerSchema = z.object({
  nidn: z.string().trim().min(1, 'Isi NIDN.').max(20, 'NIDN maksimal 20 karakter.'),
  name: z.string().trim().min(1, 'Isi nama lengkap.').max(120, 'Maksimal 120 karakter.'),
  email: z.union([z.literal(''), z.string().trim().email('Format email tidak valid.')]),
  phone: z.string().trim().max(20, 'Telepon maksimal 20 karakter.'),
  program: z.string().trim().min(1, 'Isi program studi.').max(80, 'Maksimal 80 karakter.'),
  status: z.enum(['aktif', 'nonaktif']),
});

type LecturerFormValues = z.infer<typeof lecturerSchema>;

export default function LecturersPage() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);

  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('name');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<LecturerStatus | ''>('');
  const debouncedSearch = useDebounce(search, 250);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLecturer, setEditingLecturer] = useState<Lecturer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Lecturer | null>(null);
  const [creatingAccountId, setCreatingAccountId] = useState<number | null>(null);
  const [secretCredentials, setSecretCredentials] = useState<TemporaryAccountCredentials | null>(
    null,
  );
  const [bannerError, setBannerError] = useState<string | null>(null);

  const queryParams = {
    page,
    per_page: 20,
    sort,
    q: debouncedSearch,
    status: statusFilter,
  };

  const lecturersQuery = useQuery({
    queryKey: queryKeys.lecturers.list(queryParams),
    queryFn: () => lecturerService.list(queryParams),
  });

  const form = useForm<LecturerFormValues>({
    resolver: zodResolver(lecturerSchema),
    defaultValues: {
      nidn: '',
      name: '',
      email: '',
      phone: '',
      program: '',
      status: 'aktif',
    },
  });

  const invalidateLecturers = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.lecturers.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
    ]);
  };

  const upsertMutation = useMutation({
    mutationFn: (values: LecturerFormValues) => {
      const payload = {
        nidn: values.nidn,
        name: values.name,
        email: values.email || null,
        phone: values.phone || null,
        program: values.program,
        status: values.status,
      };
      return editingLecturer
        ? lecturerService.update(editingLecturer.id, payload)
        : lecturerService.create(payload);
    },
    onSuccess: async () => {
      await invalidateLecturers();
      setModalOpen(false);
      setEditingLecturer(null);
      pushToast({
        title: editingLecturer ? 'Data dosen diperbarui.' : 'Dosen ditambahkan.',
        variant: 'success',
      });
    },
    onError: (error) => {
      const mapped = applyServerErrorsToForm(error, form.setError, [
        'nidn',
        'name',
        'email',
        'phone',
        'program',
        'status',
      ]);
      if (!mapped) {
        setBannerError(error instanceof ApiError ? error.message : 'Gagal menyimpan data dosen.');
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (lecturerId: number) => lecturerService.remove(lecturerId),
    onSuccess: async () => {
      await invalidateLecturers();
      setDeleteTarget(null);
      pushToast({ title: 'Dosen dihapus.', variant: 'success' });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal menghapus dosen',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const handleCreateAccount = async (row: Lecturer) => {
    setCreatingAccountId(row.id);
    try {
      const creds = await lecturerService.createAccount(row.id);
      await invalidateLecturers();
      setSecretCredentials(creds);
    } catch (error) {
      pushToast({
        title: 'Gagal membuat akun dosen',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setCreatingAccountId(null);
    }
  };

  const openCreate = () => {
    setEditingLecturer(null);
    setBannerError(null);
    form.reset({ nidn: '', name: '', email: '', phone: '', program: '', status: 'aktif' });
    setModalOpen(true);
  };

  const openEdit = (row: Lecturer) => {
    setEditingLecturer(row);
    setBannerError(null);
    form.reset({
      nidn: row.nidn,
      name: row.name,
      email: row.email ?? '',
      phone: row.phone ?? '',
      program: row.program,
      status: row.status,
    });
    setModalOpen(true);
  };

  const columns: ReadonlyArray<DataTableColumn<Lecturer>> = [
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
              to={`/dosen/${row.id}`}
              className="block truncate font-semibold text-ink hover:text-brand hover:underline"
            >
              {row.name}
            </Link>
            <span className="block truncate text-xs text-ink-muted">
              {row.email ?? 'Email belum diisi'}
            </span>
          </div>
        </div>
      ),
    },
    {
      id: 'nidn',
      header: 'NIDN',
      sortKey: 'nidn',
      cell: (row) => <span className="font-mono text-xs tabular-nums">{row.nidn}</span>,
    },
    {
      id: 'program',
      header: 'Program studi',
      sortKey: 'program',
      cell: (row) => row.program,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dosen"
        actions={
          <Button
            variant="brand"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreate}
          >
            Tambah dosen
          </Button>
        }
      />

      <DataTable
        data={lecturersQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        isLoading={lecturersQuery.isLoading}
        isFetching={lecturersQuery.isFetching}
        error={lecturersQuery.error}
        onRetry={() => {
          void lecturersQuery.refetch();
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
        searchPlaceholder="Cari NIDN, nama, atau email"
        filters={[
          {
            name: 'status',
            label: 'Semua status',
            value: statusFilter,
            options: STATUS_OPTIONS,
            onChange: (val) => {
              setStatusFilter(val as LecturerStatus | '');
              setPage(1);
            },
          },
        ]}
        meta={lecturersQuery.data?.meta}
        onPageChange={setPage}
        emptyTitle="Belum ada dosen"
        emptyDescription="Tambahkan dosen sebelum membuat kelas."
        renderActions={(row) => (
          <>
            {!row.has_account && (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Buat akun ${row.name}`}
                isLoading={creatingAccountId === row.id}
                leftIcon={<KeyRound className="h-3.5 w-3.5" />}
                onClick={() => void handleCreateAccount(row)}
              >
                Buat akun
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Ubah ${row.name}`}
              leftIcon={<Pencil className="h-3.5 w-3.5" />}
              onClick={() => openEdit(row)}
            >
              Ubah
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Hapus ${row.name}`}
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => setDeleteTarget(row)}
            >
              Hapus
            </Button>
          </>
        )}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingLecturer ? 'Ubah dosen' : 'Tambah dosen'}
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={upsertMutation.isPending}
            >
              Batal
            </Button>
            <Button
              variant="brand"
              type="submit"
              form="lecturer-form"
              isLoading={upsertMutation.isPending}
            >
              {editingLecturer ? 'Simpan perubahan' : 'Tambah dosen'}
            </Button>
          </>
        }
      >
        <form
          id="lecturer-form"
          noValidate
          onSubmit={form.handleSubmit((values) => {
            setBannerError(null);
            upsertMutation.mutate(values);
          })}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          {bannerError && (
            <div className="sm:col-span-2">
              <Notice variant="danger" role="alert">
                {bannerError}
              </Notice>
            </div>
          )}
          <Input
            label="NIDN"
            required
            maxLength={20}
            error={form.formState.errors.nidn?.message}
            {...form.register('nidn')}
          />
          <Select
            label="Status"
            required
            options={STATUS_OPTIONS}
            error={form.formState.errors.status?.message}
            {...form.register('status')}
          />
          <div className="sm:col-span-2">
            <Input
              label="Nama lengkap"
              required
              maxLength={120}
              error={form.formState.errors.name?.message}
              {...form.register('name')}
            />
          </div>
          <div className="sm:col-span-2">
            <Input
              label="Program studi"
              required
              maxLength={80}
              error={form.formState.errors.program?.message}
              {...form.register('program')}
            />
          </div>
          <Input
            label="Email"
            type="email"
            error={form.formState.errors.email?.message}
            {...form.register('email')}
          />
          <Input
            label="Telepon"
            type="tel"
            maxLength={20}
            error={form.formState.errors.phone?.message}
            {...form.register('phone')}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        isLoading={deleteMutation.isPending}
        title="Hapus dosen"
        message={
          deleteTarget
            ? `Data dosen ${deleteTarget.name} (${deleteTarget.nidn}) akan dihapus permanen.`
            : ''
        }
        confirmLabel="Hapus dosen"
      />

      <SecretDialog
        open={Boolean(secretCredentials)}
        onClose={() => setSecretCredentials(null)}
        username={secretCredentials?.username ?? ''}
        temporaryPassword={secretCredentials?.temporary_password ?? ''}
      />
    </div>
  );
}
