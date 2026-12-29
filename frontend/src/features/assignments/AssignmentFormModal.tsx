import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Controls';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { assignmentService } from '@/services/assignmentService';
import { attendanceService } from '@/services/attendanceService';
import { ApiError, applyServerErrorsToForm } from '@/services/errorHandler';
import { gradeService } from '@/services/gradeService';
import { queryKeys } from '@/services/queryKeys';
import { useToastStore } from '@/stores/toastStore';
import type { Assignment, GradeComponent } from '@/types/domain';
import { formatNumber, parseLocaleDecimal } from '@/utils/format';
import { ASSIGNMENT_KIND_OPTIONS, ASSIGNMENT_STATUS_OPTIONS } from './assignmentHelpers';

const assignmentFormSchema = z.object({
  title: z.string().trim().min(1, 'Isi judul tugas.').max(160, 'Maksimal 160 karakter.'),
  meeting_id: z.coerce.number().int().positive('Pilih pertemuan.'),
  kind: z.enum(['tugas', 'kuis', 'praktikum', 'proyek', 'presentasi']),
  description: z.string().max(5000, 'Maksimal 5000 karakter.'),
  component_id: z.string(),
  weight: z
    .string()
    .refine((raw) => {
      const parsed = parseLocaleDecimal(raw);
      return parsed === null || (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 100);
    }, 'Bobot harus berupa angka antara 0 sampai 100.'),
  due_at: z.string().min(1, 'Tentukan batas waktu pengumpulan.'),
  status: z.enum(['draf', 'aktif', 'ditutup']),
  allow_late: z.boolean(),
});

type AssignmentFormValues = z.infer<typeof assignmentFormSchema>;

export interface AssignmentFormModalProps {
  open: boolean;
  onClose: () => void;
  classInfo: { id: number; label: string } | null;
  editingAssignment?: Assignment | null;
  defaultMeetingId?: number;
  onSaved?: () => void;
}

function defaultDueAtOneWeek(): string {
  const nextWeek = new Date(Date.now() + 7 * 86_400_000);
  const yyyy = nextWeek.getFullYear();
  const mm = String(nextWeek.getMonth() + 1).padStart(2, '0');
  const dd = String(nextWeek.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T23:59`;
}

function todayIsoDate(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
}

export function AssignmentFormModal({
  open,
  onClose,
  classInfo,
  editingAssignment = null,
  defaultMeetingId,
  onSaved,
}: AssignmentFormModalProps) {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const classId = classInfo?.id ?? editingAssignment?.class_id ?? 0;

  const meetingsQuery = useQuery({
    queryKey: queryKeys.attendance.meetings(classId),
    queryFn: () => attendanceService.listClassMeetings(classId),
    enabled: open && classId > 0,
  });

  const componentsQuery = useQuery({
    queryKey: queryKeys.grades.components(classId),
    queryFn: () => gradeService.getClassComponents(classId),
    enabled: open && classId > 0,
  });

  const form = useForm<AssignmentFormValues>({
    resolver: zodResolver(assignmentFormSchema),
    defaultValues: {
      title: '',
      meeting_id: 0,
      kind: 'tugas',
      description: '',
      component_id: '',
      weight: '',
      due_at: defaultDueAtOneWeek(),
      status: 'aktif',
      allow_late: true,
    },
  });

  const usableMeetings = (meetingsQuery.data ?? []).filter((m) => m.status !== 'batal');

  useEffect(() => {
    if (!open) return;
    setBannerError(null);

    if (editingAssignment) {
      form.reset({
        title: editingAssignment.title,
        meeting_id: editingAssignment.meeting_id,
        kind: editingAssignment.kind,
        description: editingAssignment.description ?? '',
        component_id: editingAssignment.component_id ? String(editingAssignment.component_id) : '',
        weight: editingAssignment.weight ? String(editingAssignment.weight).replace('.', ',') : '',
        due_at: editingAssignment.due_at.slice(0, 16),
        status: editingAssignment.status,
        allow_late: editingAssignment.allow_late,
      });
      return;
    }

    const today = todayIsoDate();
    const nearest =
      usableMeetings.filter((m) => m.date <= today).at(-1) ?? usableMeetings[0];

    form.reset({
      title: '',
      meeting_id: defaultMeetingId ?? nearest?.id ?? 0,
      kind: 'tugas',
      description: '',
      component_id: '',
      weight: '',
      due_at: defaultDueAtOneWeek(),
      status: 'aktif',
      allow_late: true,
    });
  }, [open, editingAssignment, defaultMeetingId, meetingsQuery.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveMutation = useMutation({
    mutationFn: (values: AssignmentFormValues) => {
      const parsedWeight = parseLocaleDecimal(values.weight);
      const componentId = values.component_id ? Number(values.component_id) : null;
      const payload = {
        meeting_id: values.meeting_id,
        title: values.title,
        description: values.description.trim() || null,
        kind: values.kind,
        component_id: componentId,
        weight: componentId ? (parsedWeight ?? 0) : null,
        due_at: values.due_at,
        allow_late: values.allow_late,
        status: values.status,
      };
      return editingAssignment
        ? assignmentService.update(editingAssignment.id, payload)
        : assignmentService.create(payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.assignments.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.grades.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      pushToast({
        title: editingAssignment ? 'Tugas disimpan.' : 'Tugas dibuat.',
        variant: 'success',
      });
      onSaved?.();
      onClose();
    },
    onError: (error) => {
      const mapped = applyServerErrorsToForm(error, form.setError, [
        'title',
        'meeting_id',
        'kind',
        'description',
        'component_id',
        'weight',
        'due_at',
        'status',
        'allow_late',
      ]);
      if (!mapped) {
        setBannerError(error instanceof ApiError ? error.message : 'Gagal menyimpan tugas.');
      }
    },
  });

  const remainingRoom = (part: GradeComponent) =>
    part.weight -
    part.planned +
    (editingAssignment?.component_id === part.id ? editingAssignment.weight : 0);

  const isLoadingContext = meetingsQuery.isLoading || componentsQuery.isLoading;
  const noMeetings = !isLoadingContext && usableMeetings.length === 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editingAssignment
          ? 'Ubah tugas'
          : `Tugas baru untuk ${classInfo?.label ?? 'kelas'}`
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saveMutation.isPending}>
            Batal
          </Button>
          <Button
            variant="brand"
            type="submit"
            form="assignment-upsert-form"
            disabled={isLoadingContext || noMeetings}
            isLoading={saveMutation.isPending}
          >
            {editingAssignment ? 'Simpan' : 'Buat tugas'}
          </Button>
        </>
      }
    >
      {isLoadingContext ? (
        <div className="space-y-3 py-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : noMeetings ? (
        <Notice variant="warning">
          Tambahkan pertemuan yang aktif di kelas ini lebih dulu sebelum membuat tugas.
        </Notice>
      ) : (
        <form
          id="assignment-upsert-form"
          noValidate
          onSubmit={form.handleSubmit((values) => {
            setBannerError(null);
            saveMutation.mutate(values);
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
            <Input
              label="Judul"
              required
              maxLength={160}
              error={form.formState.errors.title?.message}
              {...form.register('title')}
            />
          </div>

          <Select
            label="Pertemuan"
            required
            options={usableMeetings.map((item) => ({
              value: String(item.id),
              label: `Pertemuan ${item.number}${item.topic ? `, ${item.topic}` : ''}`,
            }))}
            error={form.formState.errors.meeting_id?.message}
            {...form.register('meeting_id')}
          />

          <Select
            label="Jenis"
            required
            options={ASSIGNMENT_KIND_OPTIONS}
            error={form.formState.errors.kind?.message}
            {...form.register('kind')}
          />

          <div className="sm:col-span-2">
            <Textarea
              label="Petunjuk pengerjaan"
              rows={4}
              maxLength={5000}
              error={form.formState.errors.description?.message}
              {...form.register('description')}
            />
          </div>

          <Select
            label="Komponen penilaian"
            placeholder="Latihan tanpa bobot"
            options={(componentsQuery.data ?? []).map((part) => ({
              value: String(part.id),
              label: `${part.name}, sisa bobot ${formatNumber(remainingRoom(part))}%`,
            }))}
            error={form.formState.errors.component_id?.message}
            {...form.register('component_id')}
          />

          <Input
            label="Bobot terhadap nilai akhir (%)"
            inputMode="decimal"
            hint="Kosongkan untuk latihan tanpa bobot."
            error={form.formState.errors.weight?.message}
            {...form.register('weight')}
          />

          <Input
            label="Batas waktu"
            type="datetime-local"
            required
            error={form.formState.errors.due_at?.message}
            {...form.register('due_at')}
          />

          <Select
            label="Status"
            required
            options={ASSIGNMENT_STATUS_OPTIONS.map((opt) => ({
              value: opt.value,
              label: opt.label,
            }))}
            error={form.formState.errors.status?.message}
            {...form.register('status')}
          />

          <div className="sm:col-span-2">
            <Checkbox
              label="Terima pengumpulan terlambat"
              description="Mahasiswa tetap dapat mengumpulkan setelah batas waktu dengan penanda terlambat."
              error={form.formState.errors.allow_late?.message}
              {...form.register('allow_late')}
            />
          </div>
        </form>
      )}
    </Modal>
  );
}
