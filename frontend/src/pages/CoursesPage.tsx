import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Controls';
import { Input } from '@/components/ui/Input';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { courseService } from '@/services/courseService';
import { ApiError, applyServerErrorsToForm } from '@/services/errorHandler';
import { queryKeys } from '@/services/queryKeys';
import { useToastStore } from '@/stores/toastStore';
import type { Course } from '@/types/domain';

const ACTIVE_FILTER_OPTIONS = [
  { value: 'true', label: 'Aktif' },
  { value: 'false', label: 'Nonaktif' },
] as const;

const courseSchema = z.object({
  code: z.string().trim().min(1, 'Isi kode mata kuliah.').max(20, 'Maksimal 20 karakter.'),
  credits: z.coerce
    .number({ invalid_type_error: 'SKS harus berupa angka.' })
    .int('SKS harus bilangan bulat.')
    .min(1, 'Minimal 1 SKS.')
    .max(6, 'Maksimal 6 SKS.'),
  name: z.string().trim().min(1, 'Isi nama mata kuliah.').max(120, 'Maksimal 120 karakter.'),
  is_active: z.boolean(),
});

type CourseFormValues = z.infer<typeof courseSchema>;

export default function CoursesPage() {
  const { can } = useAuth();
  const canWrite = can('courses.write');
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);

  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('name');
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'' | 'true' | 'false'>('');
  const debouncedSearch = useDebounce(search, 250);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Course | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const queryParams = {
    page,
    per_page: 20,
    sort,
    q: debouncedSearch,
    is_active: activeFilter,
  };

  const coursesQuery = useQuery({
    queryKey: queryKeys.courses.list(queryParams),
    queryFn: () => courseService.list(queryParams),
  });

  const form = useForm<CourseFormValues>({
    resolver: zodResolver(courseSchema),
    defaultValues: { code: '', credits: 3, name: '', is_active: true },
  });

  const invalidateCourses = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
    ]);
  };

  const upsertMutation = useMutation({
    mutationFn: (values: CourseFormValues) =>
      editingCourse
        ? courseService.update(editingCourse.id, values)
        : courseService.create(values),
    onSuccess: async () => {
      await invalidateCourses();
      setModalOpen(false);
      setEditingCourse(null);
      pushToast({
        title: editingCourse ? 'Mata kuliah diperbarui.' : 'Mata kuliah ditambahkan.',
        variant: 'success',
      });
    },
    onError: (error) => {
      const mapped = applyServerErrorsToForm(error, form.setError, [
        'code',
        'credits',
        'name',
        'is_active',
      ]);
      if (!mapped) {
        setBannerError(
          error instanceof ApiError ? error.message : 'Gagal menyimpan mata kuliah.',
        );
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (courseId: number) => courseService.remove(courseId),
    onSuccess: async () => {
      await invalidateCourses();
      setDeleteTarget(null);
      pushToast({ title: 'Mata kuliah dihapus.', variant: 'success' });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal menghapus mata kuliah',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const openCreate = () => {
    setEditingCourse(null);
    setBannerError(null);
    form.reset({ code: '', credits: 3, name: '', is_active: true });
    setModalOpen(true);
  };

  const openEdit = (row: Course) => {
    setEditingCourse(row);
    setBannerError(null);
    form.reset({
      code: row.code,
      credits: row.credits,
      name: row.name,
      is_active: row.is_active,
    });
    setModalOpen(true);
  };

  const columns: ReadonlyArray<DataTableColumn<Course>> = [
    {
      id: 'name',
      header: 'Mata kuliah',
      sortKey: 'name',
      isLead: true,
      cell: (row) => <strong className="font-semibold text-ink">{row.name}</strong>,
    },
    {
      id: 'code',
      header: 'Kode',
      sortKey: 'code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'credits',
      header: 'SKS',
      sortKey: 'credits',
      numeric: true,
      cell: (row) => row.credits,
    },
    {
      id: 'lecturers',
      header: 'Pengampu semester ini',
      cell: (row) =>
        row.lecturers.length > 0 ? (
          row.lecturers.join(', ')
        ) : (
          <span className="text-xs text-ink-muted">Belum ada</span>
        ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.is_active ? 'aktif' : 'nonaktif'} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mata kuliah"
        description={canWrite ? 'Pengampu ditentukan saat Anda membuat kelas.' : undefined}
        actions={
          canWrite ? (
            <Button
              variant="brand"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openCreate}
            >
              Tambah mata kuliah
            </Button>
          ) : undefined
        }
      />

      <DataTable
        data={coursesQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        isLoading={coursesQuery.isLoading}
        isFetching={coursesQuery.isFetching}
        error={coursesQuery.error}
        onRetry={() => {
          void coursesQuery.refetch();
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
        searchPlaceholder="Cari kode atau nama"
        filters={[
          {
            name: 'is_active',
            label: 'Semua status',
            value: activeFilter,
            options: ACTIVE_FILTER_OPTIONS,
            onChange: (val) => {
              setActiveFilter(val as '' | 'true' | 'false');
              setPage(1);
            },
          },
        ]}
        meta={coursesQuery.data?.meta}
        onPageChange={setPage}
        emptyTitle="Belum ada mata kuliah"
        renderActions={
          canWrite
            ? (row) => (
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
              )
            : undefined
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCourse ? 'Ubah mata kuliah' : 'Tambah mata kuliah'}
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
              form="course-form"
              isLoading={upsertMutation.isPending}
            >
              {editingCourse ? 'Simpan perubahan' : 'Tambah mata kuliah'}
            </Button>
          </>
        }
      >
        <form
          id="course-form"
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
            label="Kode"
            required
            maxLength={20}
            error={form.formState.errors.code?.message}
            {...form.register('code')}
          />
          <Input
            label="SKS"
            type="number"
            required
            min={1}
            max={6}
            error={form.formState.errors.credits?.message}
            {...form.register('credits')}
          />
          <div className="sm:col-span-2">
            <Input
              label="Nama mata kuliah"
              required
              maxLength={120}
              error={form.formState.errors.name?.message}
              {...form.register('name')}
            />
          </div>
          <div className="sm:col-span-2">
            <Checkbox
              label="Mata kuliah aktif"
              description="Mata kuliah nonaktif tidak muncul saat membuat kelas baru."
              error={form.formState.errors.is_active?.message}
              {...form.register('is_active')}
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        isLoading={deleteMutation.isPending}
        title="Hapus mata kuliah"
        message={
          deleteTarget
            ? `Mata kuliah ${deleteTarget.code} ${deleteTarget.name} akan dihapus permanen.`
            : ''
        }
        confirmLabel="Hapus mata kuliah"
      />
    </div>
  );
}
