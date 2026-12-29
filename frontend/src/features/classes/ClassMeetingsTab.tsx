import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckSquare, ClipboardList, Pencil, Plus, Trash2 } from 'lucide-react';
import { Fragment, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Notice } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Textarea } from '@/components/ui/Textarea';
import { AssignmentFormModal } from '@/features/assignments/AssignmentFormModal';
import { useAuth } from '@/hooks/useAuth';
import { assignmentService } from '@/services/assignmentService';
import { attendanceService } from '@/services/attendanceService';
import { ApiError, applyServerErrorsToForm } from '@/services/errorHandler';
import { queryKeys } from '@/services/queryKeys';
import { useToastStore } from '@/stores/toastStore';
import type { AcademicClass, Meeting, MeetingStatus } from '@/types/domain';
import { formatWeekdayDate } from '@/utils/format';

const meetingSchema = z.object({
  number: z.coerce
    .number({ invalid_type_error: 'Nomor pertemuan harus berupa angka.' })
    .int('Harus bilangan bulat.')
    .min(1, 'Minimal pertemuan 1.')
    .max(32, 'Maksimal pertemuan 32.'),
  date: z.string().min(1, 'Pilih tanggal pertemuan.'),
  topic: z.string().trim().max(160, 'Maksimal 160 karakter.'),
  description: z.string().max(1000, 'Maksimal 1000 karakter.'),
  status: z.enum(['terjadwal', 'berlangsung', 'batal']),
});

type MeetingFormValues = z.infer<typeof meetingSchema>;

function todayWibIso(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
}

function getStatusOptionsForMeeting(editing: Meeting | null): Array<{ value: MeetingStatus; label: string }> {
  if (editing?.status === 'berlangsung') {
    return [
      { value: 'berlangsung', label: 'Sudah berlangsung' },
      { value: 'batal', label: 'Batal' },
    ];
  }
  if (editing?.status === 'batal') {
    return [
      { value: 'terjadwal', label: 'Terjadwal' },
      { value: 'batal', label: 'Batal' },
      { value: 'berlangsung', label: 'Sudah berlangsung' },
    ];
  }
  return [
    { value: 'terjadwal', label: 'Terjadwal' },
    { value: 'batal', label: 'Batal' },
  ];
}

export function ClassMeetingsTab({ klass }: { klass: AcademicClass }) {
  const { role, can } = useAuth();
  const isStudent = role === 'mahasiswa';
  const canWriteAttendance = can('attendance.write');
  const canWriteAssignments = can('assignments.write');
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Meeting | null>(null);
  const [assignmentMeetingId, setAssignmentMeetingId] = useState<number | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const meetingsQuery = useQuery({
    queryKey: queryKeys.attendance.meetings(klass.id),
    queryFn: () => attendanceService.listClassMeetings(klass.id),
  });

  const assignmentsQuery = useQuery({
    queryKey: queryKeys.assignments.list({ class_id: klass.id, per_page: 100 }),
    queryFn: () => assignmentService.list({ class_id: klass.id, per_page: 100 }),
  });

  const form = useForm<MeetingFormValues>({
    resolver: zodResolver(meetingSchema),
    defaultValues: {
      number: 1,
      date: todayWibIso(),
      topic: '',
      description: '',
      status: 'terjadwal',
    },
  });

  const invalidateMeetings = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.attendance.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.alerts.all }),
    ]);
  };

  const upsertMutation = useMutation({
    mutationFn: (values: MeetingFormValues) => {
      const payload = {
        number: values.number,
        date: values.date,
        topic: values.topic || null,
        description: values.description.trim() || null,
        status: values.status,
      };
      return editingMeeting
        ? attendanceService.updateMeeting(editingMeeting.id, payload)
        : attendanceService.createMeeting(klass.id, payload);
    },
    onSuccess: async () => {
      await invalidateMeetings();
      setModalOpen(false);
      setEditingMeeting(null);
      pushToast({
        title: editingMeeting ? 'Pertemuan diperbarui.' : 'Pertemuan ditambahkan.',
        variant: 'success',
      });
    },
    onError: (error) => {
      const mapped = applyServerErrorsToForm(error, form.setError, [
        'number',
        'date',
        'topic',
        'description',
        'status',
      ]);
      if (!mapped) {
        setBannerError(error instanceof ApiError ? error.message : 'Gagal menyimpan pertemuan.');
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (meetingId: number) => attendanceService.removeMeeting(meetingId),
    onSuccess: async () => {
      await invalidateMeetings();
      setDeleteTarget(null);
      pushToast({ title: 'Pertemuan dihapus.', variant: 'success' });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal menghapus pertemuan',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  if (meetingsQuery.isLoading) {
    return <PageSkeleton />;
  }

  if (meetingsQuery.isError) {
    return (
      <ErrorState
        error={meetingsQuery.error}
        onRetry={() => {
          void meetingsQuery.refetch();
        }}
      />
    );
  }

  const meetings = meetingsQuery.data ?? [];
  const tasks = assignmentsQuery.data?.data ?? [];
  const today = todayWibIso();

  const openCreate = () => {
    const nextNumber = (meetings.at(-1)?.number ?? 0) + 1;
    setEditingMeeting(null);
    setBannerError(null);
    form.reset({
      number: Math.min(32, nextNumber),
      date: today,
      topic: '',
      description: '',
      status: 'terjadwal',
    });
    setModalOpen(true);
  };

  const openEdit = (row: Meeting) => {
    setEditingMeeting(row);
    setBannerError(null);
    form.reset({
      number: row.number,
      date: row.date,
      topic: row.topic ?? '',
      description: row.description ?? '',
      status: row.status,
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      {!isStudent && canWriteAttendance && (
        <div className="flex justify-end">
          <Button
            variant="brand"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreate}
          >
            Tambah pertemuan
          </Button>
        </div>
      )}

      <Card>
        {meetings.length > 0 ? (
          <ul className="divide-y divide-line">
            {meetings.map((row) => {
              const meetingTasks = tasks.filter((t) => t.meeting_id === row.id);
              const isPastUnfinished = row.status === 'terjadwal' && row.date < today;

              return (
                <li
                  key={row.id}
                  className="flex flex-col justify-between gap-4 px-5 py-4 sm:flex-row sm:items-start"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h3 className="font-display text-base font-semibold text-ink">
                      Pertemuan {row.number}
                      {row.topic ? `, ${row.topic}` : ''}
                    </h3>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <span>{formatWeekdayDate(row.date)}</span>
                      {isPastUnfinished ? (
                        <Badge variant="warning">Presensi belum diisi</Badge>
                      ) : (
                        <StatusBadge status={row.status} />
                      )}
                    </div>

                    {row.description && (
                      <p className="whitespace-pre-line text-xs leading-relaxed text-ink-muted">
                        {row.description}
                      </p>
                    )}

                    {meetingTasks.length > 0 && (
                      <p className="text-xs text-ink">
                        <span className="font-medium text-ink-muted">Tugas: </span>
                        {meetingTasks.map((task, idx) => (
                          <Fragment key={task.id}>
                            {idx > 0 && ', '}
                            <Link
                              to={`/tugas/${task.id}`}
                              className="font-semibold text-brand hover:underline"
                            >
                              {task.title}
                            </Link>
                            {task.status === 'draf' && (
                              <span className="text-ink-muted"> (draf)</span>
                            )}
                          </Fragment>
                        ))}
                      </p>
                    )}
                  </div>

                  {!isStudent && (canWriteAttendance || canWriteAssignments) && (
                    <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                      {canWriteAttendance && row.status !== 'batal' && row.date <= today && (
                        <Link
                          to={`/presensi?kelas=${klass.id}&pertemuan=${row.id}`}
                          aria-label={`${row.status === 'berlangsung' ? 'Ubah' : 'Isi'} presensi pertemuan ${row.number}`}
                          className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-elevated px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-sunken"
                        >
                          <CheckSquare className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                          {row.status === 'berlangsung' ? 'Ubah presensi' : 'Isi presensi'}
                        </Link>
                      )}
                      {canWriteAssignments && row.status !== 'batal' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label={`Buat tugas pertemuan ${row.number}`}
                          leftIcon={<ClipboardList className="h-3.5 w-3.5" />}
                          onClick={() => setAssignmentMeetingId(row.id)}
                        >
                          Buat tugas
                        </Button>
                      )}
                      {canWriteAttendance && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Ubah pertemuan ${row.number}`}
                            leftIcon={<Pencil className="h-3.5 w-3.5" />}
                            onClick={() => openEdit(row)}
                          >
                            Ubah
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Hapus pertemuan ${row.number}`}
                            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                            onClick={() => setDeleteTarget(row)}
                          >
                            Hapus
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            title="Belum ada pertemuan"
            description={
              isStudent
                ? undefined
                : 'Tambahkan pertemuan untuk mulai mengisi presensi dan tugas.'
            }
          />
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingMeeting
            ? `Ubah pertemuan ${editingMeeting.number}`
            : 'Tambah pertemuan'
        }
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
              form="meeting-form"
              isLoading={upsertMutation.isPending}
            >
              {editingMeeting ? 'Simpan perubahan' : 'Tambah pertemuan'}
            </Button>
          </>
        }
      >
        <form
          id="meeting-form"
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
            label="Pertemuan ke"
            type="number"
            required
            min={1}
            max={32}
            error={form.formState.errors.number?.message}
            {...form.register('number')}
          />

          <Input
            label="Tanggal"
            type="date"
            required
            error={form.formState.errors.date?.message}
            {...form.register('date')}
          />

          <div className="sm:col-span-2">
            <Input
              label="Materi"
              maxLength={160}
              error={form.formState.errors.topic?.message}
              {...form.register('topic')}
            />
          </div>

          <div className="sm:col-span-2">
            <Textarea
              label="Deskripsi kegiatan"
              rows={3}
              maxLength={1000}
              error={form.formState.errors.description?.message}
              {...form.register('description')}
            />
          </div>

          <div className="sm:col-span-2">
            <Select
              label="Status"
              required
              options={getStatusOptionsForMeeting(editingMeeting)}
              error={form.formState.errors.status?.message}
              {...form.register('status')}
            />
          </div>
        </form>
      </Modal>

      <AssignmentFormModal
        open={assignmentMeetingId !== null}
        onClose={() => setAssignmentMeetingId(null)}
        classInfo={{ id: klass.id, label: klass.label }}
        defaultMeetingId={assignmentMeetingId ?? undefined}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        isLoading={deleteMutation.isPending}
        title="Hapus pertemuan"
        message={deleteTarget ? `Pertemuan ${deleteTarget.number} akan dihapus.` : ''}
        confirmLabel="Hapus pertemuan"
      />
    </div>
  );
}
