import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, KeyRound, Pencil, Plus, Trash2, Upload } from 'lucide-react';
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
import { StudentImportModal } from '@/features/students/StudentImportModal';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { ApiError, applyServerErrorsToForm } from '@/services/errorHandler';
import { queryKeys } from '@/services/queryKeys';
import { studentService } from '@/services/studentService';
import { useToastStore } from '@/stores/toastStore';
import type { Student, StudentStatus, TemporaryAccountCredentials } from '@/types/domain';

const STATUS_OPTIONS = [
  { value: 'aktif', label: 'Aktif' },
  { value: 'cuti', label: 'Cuti' },
  { value: 'lulus', label: 'Lulus' },
  { value: 'nonaktif', label: 'Nonaktif' },
] as const;

const studentFormSchema = z.object({
  nim: z.string().trim().min(1, 'Isi NIM.').max(20, 'NIM maksimal 20 karakter.'),
  name: z.string().trim().min(1, 'Isi nama lengkap.').max(120, 'Maksimal 120 karakter.'),
  email: z.union([z.literal(''), z.string().trim().email('Format email tidak valid.')]),
  phone: z.string().trim().max(20, 'Telepon maksimal 20 karakter.'),
  program: z.string().trim().min(1, 'Isi program studi.').max(80, 'Maksimal 80 karakter.'),
  entry_year: z.coerce
    .number({ invalid_type_error: 'Angkatan harus berupa angka tahun.' })
    .int('Angkatan harus bilangan bulat.')
    .min(1980, 'Angkatan minimal 1980.')
    .max(2100, 'Angkatan maksimal 2100.'),
  status: z.enum(['aktif', 'cuti', 'lulus', 'nonaktif']),
});

type StudentFormValues = z.infer<typeof studentFormSchema>;

export default function StudentsPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);

  const canWrite = can('students.write');
  const canImport = can('students.import');
  const canExport = can('students.export');
  const canManageAccounts = can('users.manage');

  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('name');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StudentStatus | ''>('');
  const [programFilter, setProgramFilter] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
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
    program: programFilter,
  };

  const studentsQuery = useQuery({
    queryKey: queryKeys.students.list(queryParams),
    queryFn: () => studentService.list(queryParams),
  });

  const programsQuery = useQuery({
    queryKey: queryKeys.students.programs(),
    queryFn: studentService.listPrograms,
  });

  const form = useForm<StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: {
      nim: '',
      name: '',
      email: '',
      phone: '',
      program: '',
      entry_year: new Date().getFullYear(),
      status: 'aktif',
    },
  });

  const invalidateStudents = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.students.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
    ]);
  };

  const upsertMutation = useMutation({
    mutationFn: (values: StudentFormValues) => {
      const payload = {
        nim: values.nim,
        name: values.name,
        email: values.email || null,
        phone: values.phone || null,
        program: values.program,
        entry_year: values.entry_year,
        status: values.status,
      };
      return editingStudent
        ? studentService.update(editingStudent.id, payload)
        : studentService.create(payload);
    },
    onSuccess: async () => {
      await invalidateStudents();
      setModalOpen(false);
      setEditingStudent(null);
      pushToast({
        title: editingStudent ? 'Data mahasiswa diperbarui.' : 'Mahasiswa ditambahkan.',
        variant: 'success',
      });
    },
    onError: (error) => {
      const mapped = applyServerErrorsToForm(error, form.setError, [
        'nim',
        'name',
        'email',
        'phone',
        'program',
        'entry_year',
        'status',
      ]);
      if (!mapped) {
        setBannerError(
          error instanceof ApiError ? error.message : 'Gagal menyimpan data mahasiswa.',
        );
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (studentId: number) => studentService.remove(studentId),
    onSuccess: async () => {
      await invalidateStudents();
      setDeleteTarget(null);
      pushToast({ title: 'Mahasiswa dihapus.', variant: 'success' });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal menghapus mahasiswa',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const handleCreateAccount = async (row: Student) => {
    setCreatingAccountId(row.id);
    try {
      const creds = await studentService.createAccount(row.id);
      await invalidateStudents();
      setSecretCredentials(creds);
    } catch (error) {
      pushToast({
        title: 'Gagal membuat akun mahasiswa',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setCreatingAccountId(null);
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await studentService.exportExcel();
      pushToast({ title: 'Berkas Excel diunduh.', variant: 'success' });
    } catch (error) {
      pushToast({
        title: 'Gagal mengekspor data mahasiswa',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const openCreate = () => {
    setEditingStudent(null);
    setBannerError(null);
    form.reset({
      nim: '',
      name: '',
      email: '',
      phone: '',
      program: '',
      entry_year: new Date().getFullYear(),
      status: 'aktif',
    });
    setModalOpen(true);
  };

  const openEdit = (row: Student) => {
    setEditingStudent(row);
    setBannerError(null);
    form.reset({
      nim: row.nim,
      name: row.name,
      email: row.email ?? '',
      phone: row.phone ?? '',
      program: row.program,
      entry_year: row.entry_year,
      status: row.status,
    });
    setModalOpen(true);
  };

  const columns: ReadonlyArray<DataTableColumn<Student>> = [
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
              to={`/mahasiswa/${row.id}`}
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
      id: 'nim',
      header: 'NIM',
      sortKey: 'nim',
      cell: (row) => <span className="font-mono text-xs tabular-nums">{row.nim}</span>,
    },
    {
      id: 'program',
      header: 'Program studi',
      sortKey: 'program',
      cell: (row) => row.program,
    },
    {
      id: 'entry_year',
      header: 'Angkatan',
      sortKey: 'entry_year',
      numeric: true,
      cell: (row) => row.entry_year,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
  ];

  const programOptions = (programsQuery.data ?? []).map((prog) => ({
    value: prog,
    label: prog,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mahasiswa"
        description={canWrite ? undefined : 'Peserta dari kelas yang Anda ampu.'}
        actions={
          canWrite || canImport || canExport ? (
            <>
              {canImport && (
                <Button
                  variant="secondary"
                  leftIcon={<Upload className="h-4 w-4" />}
                  onClick={() => setImportOpen(true)}
                >
                  Import Excel
                </Button>
              )}
              {canExport && (
                <Button
                  variant="secondary"
                  isLoading={isExporting}
                  leftIcon={<Download className="h-4 w-4" />}
                  onClick={() => void handleExport()}
                >
                  Export Excel
                </Button>
              )}
              {canWrite && (
                <Button
                  variant="brand"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={openCreate}
                >
                  Tambah mahasiswa
                </Button>
              )}
            </>
          ) : undefined
        }
      />

      <DataTable
        data={studentsQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        isLoading={studentsQuery.isLoading}
        isFetching={studentsQuery.isFetching}
        error={studentsQuery.error}
        onRetry={() => {
          void studentsQuery.refetch();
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
        searchPlaceholder="Cari NIM, nama, atau email"
        filters={[
          {
            name: 'status',
            label: 'Semua status',
            value: statusFilter,
            options: STATUS_OPTIONS,
            onChange: (val) => {
              setStatusFilter(val as StudentStatus | '');
              setPage(1);
            },
          },
          {
            name: 'program',
            label: 'Semua program studi',
            value: programFilter,
            options: programOptions,
            onChange: (val) => {
              setProgramFilter(val);
              setPage(1);
            },
          },
        ]}
        meta={studentsQuery.data?.meta}
        onPageChange={setPage}
        emptyTitle="Belum ada mahasiswa"
        emptyDescription={
          canWrite
            ? 'Tambahkan satu per satu atau import dari Excel.'
            : 'Peserta kelas Anda akan muncul di sini.'
        }
        renderActions={
          canWrite || canManageAccounts
            ? (row) => (
                <>
                  {canManageAccounts && !row.has_account && (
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
                  {canWrite && (
                    <>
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
                </>
              )
            : undefined
        }
      />

      {/* Modal Tambah / Ubah Mahasiswa */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingStudent ? 'Ubah mahasiswa' : 'Tambah mahasiswa'}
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
              form="student-form"
              isLoading={upsertMutation.isPending}
            >
              {editingStudent ? 'Simpan perubahan' : 'Tambah mahasiswa'}
            </Button>
          </>
        }
      >
        <form
          id="student-form"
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
            label="NIM"
            required
            maxLength={20}
            error={form.formState.errors.nim?.message}
            {...form.register('nim')}
          />
          <Input
            label="Angkatan"
            type="number"
            required
            min={1980}
            max={2100}
            error={form.formState.errors.entry_year?.message}
            {...form.register('entry_year')}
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
          <Input
            label="Program studi"
            required
            maxLength={80}
            error={form.formState.errors.program?.message}
            {...form.register('program')}
          />
          <Select
            label="Status"
            required
            options={STATUS_OPTIONS}
            error={form.formState.errors.status?.message}
            {...form.register('status')}
          />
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

      <StudentImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onCommitted={() => {
          void invalidateStudents();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        isLoading={deleteMutation.isPending}
        title="Hapus mahasiswa"
        message={
          deleteTarget
            ? `Data mahasiswa ${deleteTarget.name} (${deleteTarget.nim}) akan dihapus permanen.`
            : ''
        }
        confirmLabel="Hapus mahasiswa"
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
