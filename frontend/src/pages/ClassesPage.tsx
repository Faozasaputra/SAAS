import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Controls';
import { Input } from '@/components/ui/Input';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { classService } from '@/services/classService';
import { courseService } from '@/services/courseService';
import { ApiError, applyServerErrorsToForm } from '@/services/errorHandler';
import { lecturerService } from '@/services/lecturerService';
import { queryKeys } from '@/services/queryKeys';
import { semesterService } from '@/services/semesterService';
import { useToastStore } from '@/stores/toastStore';
import type { AcademicClass, Lecturer, Semester } from '@/types/domain';
import { formatDate } from '@/utils/format';

const classSchema = z.object({
  course_id: z.coerce.number().int().positive('Pilih mata kuliah.'),
  semester_id: z.coerce.number().int().positive('Pilih semester.'),
  lecturer_id: z.coerce.number().int().positive('Pilih dosen pengampu.'),
  code: z.string().trim().min(1, 'Isi kode kelas.').max(10, 'Maksimal 10 karakter.'),
  capacity: z.coerce
    .number({ invalid_type_error: 'Kapasitas harus berupa angka.' })
    .int('Kapasitas harus bilangan bulat.')
    .min(1, 'Minimal 1 peserta.')
    .max(500, 'Maksimal 500 peserta.'),
  schedule: z.string().trim().max(60, 'Maksimal 60 karakter.'),
  room: z.string().trim().max(40, 'Maksimal 40 karakter.'),
});

type ClassFormValues = z.infer<typeof classSchema>;

const semesterSchema = z.object({
  code: z.string().trim().min(1, 'Isi kode semester.').max(10, 'Maksimal 10 karakter.'),
  name: z.string().trim().min(1, 'Isi nama semester.').max(60, 'Maksimal 60 karakter.'),
  start_date: z.string().min(1, 'Pilih tanggal mulai.'),
  end_date: z.string().min(1, 'Pilih tanggal selesai.'),
  is_active: z.boolean(),
});

type SemesterFormValues = z.infer<typeof semesterSchema>;

async function fetchAllLecturers(): Promise<Lecturer[]> {
  const rows: Lecturer[] = [];
  for (let page = 1, pages = 1; page <= pages; page += 1) {
    const res = await lecturerService.list({ page, per_page: 100 });
    rows.push(...res.data);
    pages = res.meta.pages;
  }
  return rows;
}

function ClassesTabSection({
  semesters,
  targetHash,
  canWrite,
  isStudent,
}: {
  semesters: readonly Semester[];
  targetHash: string;
  canWrite: boolean;
  isStudent: boolean;
}) {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);

  const activeSemester = semesters.find((s) => s.is_active);
  const [semesterFilter, setSemesterFilter] = useState<string>(() =>
    activeSemester ? String(activeSemester.id) : '',
  );

  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('course');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<AcademicClass | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AcademicClass | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const queryParams = {
    page,
    per_page: 20,
    sort,
    q: debouncedSearch,
    semester_id: semesterFilter ? Number(semesterFilter) : ('' as const),
  };

  const classesQuery = useQuery({
    queryKey: queryKeys.classes.list(queryParams),
    queryFn: () => classService.list(queryParams),
  });

  const coursesOptionsQuery = useQuery({
    queryKey: queryKeys.courses.list({ all: true }),
    queryFn: () => courseService.listAll(),
    enabled: canWrite && modalOpen,
  });

  const lecturersOptionsQuery = useQuery({
    queryKey: queryKeys.lecturers.list({ all: true }),
    queryFn: fetchAllLecturers,
    enabled: canWrite && modalOpen,
  });

  const form = useForm<ClassFormValues>({
    resolver: zodResolver(classSchema),
    defaultValues: {
      course_id: 0,
      semester_id: activeSemester?.id ?? 0,
      lecturer_id: 0,
      code: 'A',
      capacity: 40,
      schedule: '',
      room: '',
    },
  });

  const invalidateClasses = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.classes.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
    ]);
  };

  const upsertMutation = useMutation({
    mutationFn: (values: ClassFormValues) => {
      const payload = {
        course_id: values.course_id,
        semester_id: values.semester_id,
        lecturer_id: values.lecturer_id,
        code: values.code,
        capacity: values.capacity,
        schedule: values.schedule || null,
        room: values.room || null,
      };
      return editingClass
        ? classService.update(editingClass.id, payload)
        : classService.create(payload);
    },
    onSuccess: async () => {
      await invalidateClasses();
      setModalOpen(false);
      setEditingClass(null);
      pushToast({
        title: editingClass ? 'Data kelas diperbarui.' : 'Kelas baru ditambahkan.',
        variant: 'success',
      });
    },
    onError: (error) => {
      const mapped = applyServerErrorsToForm(error, form.setError, [
        'course_id',
        'semester_id',
        'lecturer_id',
        'code',
        'capacity',
        'schedule',
        'room',
      ]);
      if (!mapped) {
        setBannerError(error instanceof ApiError ? error.message : 'Gagal menyimpan kelas.');
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (classId: number) => classService.remove(classId),
    onSuccess: async () => {
      await invalidateClasses();
      setDeleteTarget(null);
      pushToast({ title: 'Kelas dihapus.', variant: 'success' });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal menghapus kelas',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const openCreate = () => {
    setEditingClass(null);
    setBannerError(null);
    form.reset({
      course_id: 0,
      semester_id: activeSemester?.id ?? semesters[0]?.id ?? 0,
      lecturer_id: 0,
      code: 'A',
      capacity: 40,
      schedule: '',
      room: '',
    });
    setModalOpen(true);
  };

  const openEdit = (row: AcademicClass) => {
    setEditingClass(row);
    setBannerError(null);
    form.reset({
      course_id: row.course_id,
      semester_id: row.semester_id,
      lecturer_id: row.lecturer_id,
      code: row.code,
      capacity: row.capacity,
      schedule: row.schedule ?? '',
      room: row.room ?? '',
    });
    setModalOpen(true);
  };

  const columns: ReadonlyArray<DataTableColumn<AcademicClass>> = [
    {
      id: 'label',
      header: 'Kelas',
      sortKey: 'course',
      isLead: true,
      cell: (row) => (
        <div>
          <Link
            to={`/kelas/${row.id}${targetHash}`}
            className="font-semibold text-ink hover:text-brand hover:underline"
          >
            {row.label}
          </Link>
          <span className="mt-0.5 block text-xs text-ink-muted">{row.semester_name}</span>
        </div>
      ),
    },
    {
      id: 'lecturer',
      header: 'Dosen',
      sortKey: 'lecturer',
      cell: (row) => row.lecturer_name,
    },
    {
      id: 'schedule',
      header: 'Jadwal',
      cell: (row) => [row.schedule, row.room].filter(Boolean).join(', ') || '-',
    },
    {
      id: 'credits',
      header: 'SKS',
      numeric: true,
      cell: (row) => row.credits,
    },
    {
      id: 'members',
      header: 'Peserta',
      numeric: true,
      cell: (row) => `${row.members} / ${row.capacity}`,
    },
  ];

  const availableCourses = (coursesOptionsQuery.data ?? []).filter(
    (c) => c.is_active || c.id === editingClass?.course_id,
  );
  const availableLecturers = (lecturersOptionsQuery.data ?? []).filter(
    (l) => l.status === 'aktif' || l.id === editingClass?.lecturer_id,
  );

  return (
    <div className="space-y-4">
      <DataTable
        data={classesQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        isLoading={classesQuery.isLoading}
        isFetching={classesQuery.isFetching}
        error={classesQuery.error}
        onRetry={() => {
          void classesQuery.refetch();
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
        searchPlaceholder="Cari mata kuliah atau dosen"
        filters={[
          {
            name: 'semester_id',
            label: 'Semua semester',
            value: semesterFilter,
            options: semesters.map((s) => ({ value: String(s.id), label: s.name })),
            onChange: (val) => {
              setSemesterFilter(val);
              setPage(1);
            },
          },
        ]}
        toolbarActions={
          canWrite ? (
            <Button
              variant="brand"
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openCreate}
            >
              Tambah kelas
            </Button>
          ) : undefined
        }
        meta={classesQuery.data?.meta}
        onPageChange={setPage}
        emptyTitle={
          isStudent ? 'Anda belum terdaftar di kelas mana pun' : 'Belum ada kelas'
        }
        emptyDescription={
          isStudent ? 'Hubungi bagian akademik bila ini tidak sesuai.' : undefined
        }
        renderActions={
          canWrite
            ? (row) => (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Ubah ${row.label}`}
                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                    onClick={() => openEdit(row)}
                  >
                    Ubah
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Hapus ${row.label}`}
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
        title={editingClass ? 'Ubah kelas' : 'Tambah kelas'}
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
              form="class-form"
              isLoading={upsertMutation.isPending}
            >
              {editingClass ? 'Simpan perubahan' : 'Tambah kelas'}
            </Button>
          </>
        }
      >
        <form
          id="class-form"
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

          <div className="sm:col-span-2">
            <Select
              label="Mata kuliah"
              required
              placeholder="Pilih mata kuliah"
              options={availableCourses.map((c) => ({
                value: String(c.id),
                label: `${c.code} ${c.name}`,
              }))}
              error={form.formState.errors.course_id?.message}
              {...form.register('course_id')}
            />
          </div>

          <Select
            label="Semester"
            required
            placeholder="Pilih semester"
            options={semesters.map((s) => ({ value: String(s.id), label: s.name }))}
            error={form.formState.errors.semester_id?.message}
            {...form.register('semester_id')}
          />

          <Select
            label="Dosen pengampu"
            required
            placeholder="Pilih dosen"
            options={availableLecturers.map((l) => ({
              value: String(l.id),
              label: l.name,
            }))}
            error={form.formState.errors.lecturer_id?.message}
            {...form.register('lecturer_id')}
          />

          <Input
            label="Kode kelas"
            required
            maxLength={10}
            error={form.formState.errors.code?.message}
            {...form.register('code')}
          />

          <Input
            label="Kapasitas"
            type="number"
            required
            min={1}
            max={500}
            error={form.formState.errors.capacity?.message}
            {...form.register('capacity')}
          />

          <Input
            label="Jadwal"
            maxLength={60}
            placeholder="Contoh: Senin 08:00-10:30"
            error={form.formState.errors.schedule?.message}
            {...form.register('schedule')}
          />

          <Input
            label="Ruang"
            maxLength={40}
            placeholder="Contoh: Lab 2"
            error={form.formState.errors.room?.message}
            {...form.register('room')}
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
        title="Hapus kelas"
        message={
          deleteTarget
            ? `Kelas ${deleteTarget.label} akan dihapus permanen. Kelas yang sudah memiliki peserta atau pertemuan tidak dapat dihapus.`
            : ''
        }
        confirmLabel="Hapus kelas"
      />
    </div>
  );
}

function SemestersTabSection() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);

  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('-start_date');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSemester, setEditingSemester] = useState<Semester | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Semester | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const params = { page, per_page: 20, sort };
  const semestersQuery = useQuery({
    queryKey: queryKeys.semesters.list(params),
    queryFn: () => semesterService.list(params),
  });

  const form = useForm<SemesterFormValues>({
    resolver: zodResolver(semesterSchema),
    defaultValues: {
      code: '',
      name: '',
      start_date: '',
      end_date: '',
      is_active: false,
    },
  });

  const invalidateSemesters = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.semesters.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.classes.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
    ]);
  };

  const upsertMutation = useMutation({
    mutationFn: (values: SemesterFormValues) =>
      editingSemester
        ? semesterService.update(editingSemester.id, values)
        : semesterService.create(values),
    onSuccess: async () => {
      await invalidateSemesters();
      setModalOpen(false);
      setEditingSemester(null);
      pushToast({
        title: editingSemester ? 'Semester diperbarui.' : 'Semester ditambahkan.',
        variant: 'success',
      });
    },
    onError: (error) => {
      const mapped = applyServerErrorsToForm(error, form.setError, [
        'code',
        'name',
        'start_date',
        'end_date',
        'is_active',
      ]);
      if (!mapped) {
        setBannerError(error instanceof ApiError ? error.message : 'Gagal menyimpan semester.');
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (semesterId: number) => semesterService.remove(semesterId),
    onSuccess: async () => {
      await invalidateSemesters();
      setDeleteTarget(null);
      pushToast({ title: 'Semester dihapus.', variant: 'success' });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal menghapus semester',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const openCreate = () => {
    setEditingSemester(null);
    setBannerError(null);
    form.reset({ code: '', name: '', start_date: '', end_date: '', is_active: false });
    setModalOpen(true);
  };

  const openEdit = (row: Semester) => {
    setEditingSemester(row);
    setBannerError(null);
    form.reset({
      code: row.code,
      name: row.name,
      start_date: row.start_date,
      end_date: row.end_date,
      is_active: row.is_active,
    });
    setModalOpen(true);
  };

  const columns: ReadonlyArray<DataTableColumn<Semester>> = [
    {
      id: 'name',
      header: 'Semester',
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
      id: 'start_date',
      header: 'Mulai',
      sortKey: 'start_date',
      cell: (row) => formatDate(row.start_date),
    },
    {
      id: 'end_date',
      header: 'Selesai',
      cell: (row) => formatDate(row.end_date),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusBadge
          status={row.is_active ? 'aktif' : 'nonaktif'}
          label={row.is_active ? 'Aktif' : 'Tidak aktif'}
        />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <DataTable
        data={semestersQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        isLoading={semestersQuery.isLoading}
        isFetching={semestersQuery.isFetching}
        error={semestersQuery.error}
        onRetry={() => {
          void semestersQuery.refetch();
        }}
        sort={sort}
        onSortChange={(next) => {
          setSort(next);
          setPage(1);
        }}
        toolbarActions={
          <Button
            variant="brand"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreate}
          >
            Tambah semester
          </Button>
        }
        meta={semestersQuery.data?.meta}
        onPageChange={setPage}
        emptyTitle="Belum ada semester"
        renderActions={(row) => (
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
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingSemester ? 'Ubah semester' : 'Tambah semester'}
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
              form="semester-form"
              isLoading={upsertMutation.isPending}
            >
              {editingSemester ? 'Simpan perubahan' : 'Tambah semester'}
            </Button>
          </>
        }
      >
        <form
          id="semester-form"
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
            maxLength={10}
            placeholder="20261"
            error={form.formState.errors.code?.message}
            {...form.register('code')}
          />

          <Input
            label="Nama semester"
            required
            maxLength={60}
            placeholder="Gasal 2026/2027"
            error={form.formState.errors.name?.message}
            {...form.register('name')}
          />

          <Input
            label="Tanggal mulai"
            type="date"
            required
            error={form.formState.errors.start_date?.message}
            {...form.register('start_date')}
          />

          <Input
            label="Tanggal selesai"
            type="date"
            required
            error={form.formState.errors.end_date?.message}
            {...form.register('end_date')}
          />

          <div className="sm:col-span-2">
            <Checkbox
              label="Jadikan semester aktif"
              description="Mengaktifkan semester ini akan menonaktifkan semester aktif sebelumnya."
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
        title="Hapus semester"
        message={
          deleteTarget
            ? `Semester ${deleteTarget.name} akan dihapus permanen. Semester yang aktif atau sudah memiliki kelas tidak dapat dihapus.`
            : ''
        }
        confirmLabel="Hapus semester"
      />
    </div>
  );
}

export default function ClassesPage() {
  const { role, can } = useAuth();
  const isStudent = role === 'mahasiswa';
  const canWrite = can('classes.write');
  const [searchParams] = useSearchParams();

  const wantedTab = searchParams.get('buka');
  const targetHash =
    wantedTab && ['pertemuan', 'nilai', 'tugas'].includes(wantedTab) ? `#${wantedTab}` : '';

  const allSemestersQuery = useQuery({
    queryKey: queryKeys.semesters.list({ all: true }),
    queryFn: () => semesterService.listAll(),
  });

  const description = canWrite
    ? 'Dashboard, alert, dan laporan mengikuti semester aktif.'
    : isStudent
      ? 'Kelas yang Anda ikuti.'
      : targetHash
        ? `Pilih kelas untuk membuka ${wantedTab}.`
        : 'Kelas yang Anda ampu.';

  if (allSemestersQuery.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Kelas" description={description} />
        <PageSkeleton />
      </div>
    );
  }

  if (allSemestersQuery.isError) {
    return (
      <div className="space-y-6">
        <PageHeader title="Kelas" description={description} />
        <ErrorState
          error={allSemestersQuery.error}
          onRetry={() => {
            void allSemestersQuery.refetch();
          }}
        />
      </div>
    );
  }

  const semesters = allSemestersQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Kelas" description={description} />

      {canWrite ? (
        <Tabs
          syncHash
          defaultKey="kelas"
          items={[
            {
              key: 'kelas',
              label: 'Daftar kelas',
              content: (
                <ClassesTabSection
                  semesters={semesters}
                  targetHash={targetHash}
                  canWrite={canWrite}
                  isStudent={isStudent}
                />
              ),
            },
            {
              key: 'semester',
              label: 'Semester',
              content: <SemestersTabSection />,
            },
          ]}
        />
      ) : (
        <ClassesTabSection
          semesters={semesters}
          targetHash={targetHash}
          canWrite={canWrite}
          isStudent={isStudent}
        />
      )}
    </div>
  );
}
