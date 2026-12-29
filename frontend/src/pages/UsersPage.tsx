import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { Avatar } from '@/components/ui/Avatar';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Controls';
import { Input } from '@/components/ui/Input';
import { ConfirmDialog, Modal, SecretDialog } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { useDebounce } from '@/hooks/useDebounce';
import { ApiError, applyServerErrorsToForm } from '@/services/errorHandler';
import { queryKeys } from '@/services/queryKeys';
import { userService } from '@/services/userService';
import { useToastStore } from '@/stores/toastStore';
import type { TemporaryAccountCredentials, User } from '@/types/domain';
import { ROLE_LABELS, type UserRole } from '@/types/rbac';
import { formatDateTime } from '@/utils/format';

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Administrator' },
  { value: 'dosen', label: 'Dosen' },
  { value: 'mahasiswa', label: 'Mahasiswa' },
] as const;

const createAdminSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Nama pengguna minimal 3 karakter.')
    .max(50, 'Nama pengguna maksimal 50 karakter.')
    .regex(/^[A-Za-z0-9._-]+$/, 'Gunakan huruf, angka, titik, garis bawah, atau tanda hubung.'),
  full_name: z.string().trim().min(1, 'Isi nama lengkap.').max(120, 'Maksimal 120 karakter.'),
  email: z.union([z.literal(''), z.string().trim().email('Format email tidak valid.')]),
});

type CreateAdminFormValues = z.infer<typeof createAdminSchema>;

const editUserSchema = z.object({
  full_name: z.string().trim().min(1, 'Isi nama lengkap.').max(120, 'Maksimal 120 karakter.'),
  email: z.union([z.literal(''), z.string().trim().email('Format email tidak valid.')]),
  role: z.enum(['admin', 'dosen', 'mahasiswa']),
  is_enabled: z.boolean(),
});

type EditUserFormValues = z.infer<typeof editUserSchema>;

export default function UsersPage() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);

  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('full_name');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | ''>('');
  const debouncedSearch = useDebounce(search, 250);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [secretCredentials, setSecretCredentials] = useState<TemporaryAccountCredentials | null>(
    null,
  );
  const [formBannerError, setFormBannerError] = useState<string | null>(null);

  const queryParams = {
    page,
    per_page: 20,
    sort,
    q: debouncedSearch,
    role: roleFilter,
  };

  const usersQuery = useQuery({
    queryKey: queryKeys.users.list(queryParams),
    queryFn: () => userService.list(queryParams),
  });

  const createForm = useForm<CreateAdminFormValues>({
    resolver: zodResolver(createAdminSchema),
    defaultValues: { username: '', full_name: '', email: '' },
  });

  const editForm = useForm<EditUserFormValues>({
    resolver: zodResolver(editUserSchema),
    defaultValues: { full_name: '', email: '', role: 'admin', is_enabled: true },
  });

  const invalidateUsers = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.users.all });

  const createMutation = useMutation({
    mutationFn: (values: CreateAdminFormValues) =>
      userService.createAdmin({
        username: values.username,
        full_name: values.full_name,
        email: values.email || null,
      }),
    onSuccess: async (created) => {
      await invalidateUsers();
      setCreateOpen(false);
      createForm.reset();
      setSecretCredentials({
        username: created.username,
        temporary_password: created.temporary_password,
      });
    },
    onError: (error) => {
      const mapped = applyServerErrorsToForm(error, createForm.setError, [
        'username',
        'full_name',
        'email',
      ]);
      if (!mapped) {
        setFormBannerError(error instanceof ApiError ? error.message : 'Gagal menambah pengguna.');
      }
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: number; values: EditUserFormValues }) =>
      userService.update(id, {
        full_name: values.full_name,
        email: values.email || null,
        role: values.role,
        is_enabled: values.is_enabled,
      }),
    onSuccess: async () => {
      await invalidateUsers();
      setEditingUser(null);
      pushToast({ title: 'Perubahan pengguna disimpan.', variant: 'success' });
    },
    onError: (error) => {
      const mapped = applyServerErrorsToForm(error, editForm.setError, [
        'full_name',
        'email',
        'role',
        'is_enabled',
      ]);
      if (!mapped) {
        setFormBannerError(error instanceof ApiError ? error.message : 'Gagal mengubah pengguna.');
      }
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: (userId: number) => userService.resetPassword(userId),
    onSuccess: async (creds) => {
      await invalidateUsers();
      setResetTarget(null);
      setSecretCredentials(creds);
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal mereset kata sandi',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (userId: number) => userService.remove(userId),
    onSuccess: async () => {
      await invalidateUsers();
      setDeleteTarget(null);
      pushToast({ title: 'Pengguna dihapus.', variant: 'success' });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal menghapus pengguna',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const openEditModal = (row: User) => {
    setFormBannerError(null);
    editForm.reset({
      full_name: row.full_name,
      email: row.email ?? '',
      role: row.role,
      is_enabled: row.is_enabled,
    });
    setEditingUser(row);
  };

  const columns: ReadonlyArray<DataTableColumn<User>> = [
    {
      id: 'full_name',
      header: 'Nama',
      sortKey: 'full_name',
      isLead: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar name={row.full_name} photo={row.photo} size="sm" />
          <div className="min-w-0">
            <strong className="block truncate font-semibold text-ink">{row.full_name}</strong>
            {row.email && <span className="block truncate text-xs text-ink-muted">{row.email}</span>}
          </div>
        </div>
      ),
    },
    {
      id: 'username',
      header: 'Nama pengguna',
      sortKey: 'username',
      cell: (row) => <span className="font-mono text-xs">{row.username}</span>,
    },
    {
      id: 'role',
      header: 'Peran',
      cell: (row) => ROLE_LABELS[row.role],
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.is_enabled ? 'aktif' : 'nonaktif'} />,
    },
    {
      id: 'last_login_at',
      header: 'Login terakhir',
      sortKey: 'last_login_at',
      cell: (row) => (row.last_login_at ? formatDateTime(row.last_login_at) : 'Belum pernah'),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengguna"
        description="Buat akun dosen dan mahasiswa dari halaman datanya masing-masing."
        actions={
          <Button
            variant="brand"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setFormBannerError(null);
              createForm.reset({ username: '', full_name: '', email: '' });
              setCreateOpen(true);
            }}
          >
            Tambah administrator
          </Button>
        }
      />

      <DataTable
        data={usersQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        isLoading={usersQuery.isLoading}
        isFetching={usersQuery.isFetching}
        error={usersQuery.error}
        onRetry={() => {
          void usersQuery.refetch();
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
        searchPlaceholder="Cari nama atau email"
        filters={[
          {
            name: 'role',
            label: 'Semua peran',
            value: roleFilter,
            options: ROLE_OPTIONS,
            onChange: (val) => {
              setRoleFilter(val as UserRole | '');
              setPage(1);
            },
          },
        ]}
        meta={usersQuery.data?.meta}
        onPageChange={setPage}
        emptyTitle="Belum ada pengguna"
        renderActions={(row) => (
          <>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Reset kata sandi ${row.full_name}`}
              leftIcon={<KeyRound className="h-3.5 w-3.5" />}
              onClick={() => setResetTarget(row)}
            >
              Reset kata sandi
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Ubah ${row.full_name}`}
              leftIcon={<Pencil className="h-3.5 w-3.5" />}
              onClick={() => openEditModal(row)}
            >
              Ubah
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Hapus ${row.full_name}`}
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => setDeleteTarget(row)}
            >
              Hapus
            </Button>
          </>
        )}
      />

      {/* Modal Tambah Administrator */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tambah administrator"
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setCreateOpen(false)}
              disabled={createMutation.isPending}
            >
              Batal
            </Button>
            <Button
              variant="brand"
              type="submit"
              form="create-admin-form"
              isLoading={createMutation.isPending}
            >
              Tambah administrator
            </Button>
          </>
        }
      >
        <form
          id="create-admin-form"
          noValidate
          onSubmit={createForm.handleSubmit((values) => {
            setFormBannerError(null);
            createMutation.mutate(values);
          })}
          className="space-y-4"
        >
          {formBannerError && (
            <Notice variant="danger" role="alert">
              {formBannerError}
            </Notice>
          )}
          <Input
            label="Nama pengguna"
            required
            maxLength={50}
            error={createForm.formState.errors.username?.message}
            {...createForm.register('username')}
          />
          <Input
            label="Nama lengkap"
            required
            maxLength={120}
            error={createForm.formState.errors.full_name?.message}
            {...createForm.register('full_name')}
          />
          <Input
            label="Email"
            type="email"
            error={createForm.formState.errors.email?.message}
            {...createForm.register('email')}
          />
        </form>
      </Modal>

      {/* Modal Ubah Pengguna */}
      <Modal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title="Ubah pengguna"
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setEditingUser(null)}
              disabled={updateMutation.isPending}
            >
              Batal
            </Button>
            <Button
              variant="brand"
              type="submit"
              form="edit-user-form"
              isLoading={updateMutation.isPending}
            >
              Simpan perubahan
            </Button>
          </>
        }
      >
        <form
          id="edit-user-form"
          noValidate
          onSubmit={editForm.handleSubmit((values) => {
            if (!editingUser) return;
            setFormBannerError(null);
            updateMutation.mutate({ id: editingUser.id, values });
          })}
          className="space-y-4"
        >
          {formBannerError && (
            <Notice variant="danger" role="alert">
              {formBannerError}
            </Notice>
          )}
          <Input
            label="Nama lengkap"
            required
            maxLength={120}
            error={editForm.formState.errors.full_name?.message}
            {...editForm.register('full_name')}
          />
          <Input
            label="Email"
            type="email"
            error={editForm.formState.errors.email?.message}
            {...editForm.register('email')}
          />
          <Select
            label="Peran"
            required
            options={ROLE_OPTIONS}
            error={editForm.formState.errors.role?.message}
            {...editForm.register('role')}
          />
          <Checkbox
            label="Akun aktif"
            description="Nonaktifkan untuk mencabut akses masuk tanpa menghapus akun."
            error={editForm.formState.errors.is_enabled?.message}
            {...editForm.register('is_enabled')}
          />
        </form>
      </Modal>

      {/* Konfirmasi Reset Kata Sandi */}
      <ConfirmDialog
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        onConfirm={() => {
          if (resetTarget) resetPasswordMutation.mutate(resetTarget.id);
        }}
        isLoading={resetPasswordMutation.isPending}
        variant="brand"
        title="Reset kata sandi"
        message={
          resetTarget
            ? `Kata sandi ${resetTarget.full_name} akan diganti dan semua sesinya berakhir.`
            : ''
        }
        confirmLabel="Reset kata sandi"
      />

      {/* Konfirmasi Hapus Pengguna */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        isLoading={deleteMutation.isPending}
        title="Hapus pengguna"
        message={
          deleteTarget
            ? `Akun ${deleteTarget.full_name} akan dihapus. Data akademiknya tetap ada.`
            : ''
        }
        confirmLabel="Hapus pengguna"
      />

      {/* Dialog Kata Sandi Sementara Sekali Tampil */}
      <SecretDialog
        open={Boolean(secretCredentials)}
        onClose={() => setSecretCredentials(null)}
        username={secretCredentials?.username ?? ''}
        temporaryPassword={secretCredentials?.temporary_password ?? ''}
      />
    </div>
  );
}
