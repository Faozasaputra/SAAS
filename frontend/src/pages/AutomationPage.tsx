import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Clock,
  FileSpreadsheet,
  FileText,
  Info,
  Play,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { DropZone } from '@/components/forms/DropZone';
import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, FactsList, Notice } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Controls';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { WorkerStatusBanner } from '@/features/dashboard/DashboardShared';
import { ImportErrorsList } from '@/features/grades/ClassFileImportModal';
import { automationService } from '@/services/automationService';
import { ApiError, applyServerErrorsToForm } from '@/services/errorHandler';
import { gradeService } from '@/services/gradeService';
import { queryKeys } from '@/services/queryKeys';
import { useToastStore } from '@/stores/toastStore';
import type {
  AutomationJob,
  AutomationRun,
  AutomationRunStatus,
  AutomationTrigger,
  ExportFormat,
  ImportedFile,
} from '@/types/domain';
import { formatDateTime, formatNumber } from '@/utils/format';

const TRIGGER_LABELS: Record<AutomationTrigger, string> = {
  schedule: 'Jadwal',
  manual: 'Manual',
  retry: 'Percobaan ulang',
  catchup: 'Susulan',
};

const RUN_STATUS_FILTER_OPTIONS = [
  { value: 'success', label: 'Berhasil' },
  { value: 'failed', label: 'Gagal' },
  { value: 'running', label: 'Berjalan' },
  { value: 'queued', label: 'Menunggu worker' },
] as const;

const jobScheduleSchema = z.object({
  run_time: z.string(),
  interval_minutes: z.coerce
    .number({ invalid_type_error: 'Interval harus berupa angka.' })
    .int()
    .min(1, 'Minimal 1 menit.')
    .max(1440, 'Maksimal 1440 menit.'),
  max_retries: z.coerce
    .number({ invalid_type_error: 'Harus berupa angka.' })
    .int()
    .min(0, 'Minimal 0.')
    .max(10, 'Maksimal 10.'),
  retry_delay_seconds: z.coerce
    .number({ invalid_type_error: 'Harus berupa angka.' })
    .int()
    .min(5, 'Minimal 5 detik.')
    .max(3600, 'Maksimal 3600 detik.'),
  is_enabled: z.boolean(),
});

type JobScheduleFormValues = z.infer<typeof jobScheduleSchema>;

function AutomationFilesTab() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);
  const timersRef = useRef<number[]>([]);

  const [page, setPage] = useState(1);
  const [isUploading, setIsUploading] = useState(false);
  const [errorsModalFile, setErrorsModalFile] = useState<ImportedFile | null>(null);
  const [downloadingReportKey, setDownloadingReportKey] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current = [];
    };
  }, []);

  const params = { page, per_page: 20 };
  const filesQuery = useQuery({
    queryKey: queryKeys.automation.files(params),
    queryFn: () => automationService.listFiles(params),
  });

  const handleUploadFile = async (file: File) => {
    setIsUploading(true);
    try {
      const res = await automationService.uploadIncomingFile(file);
      pushToast({
        title: `${res.filename} berisi ${res.rows} baris.`,
        description: 'Worker memprosesnya dalam beberapa detik.',
        variant: 'success',
      });
      for (const waitMs of [500, 8000, 16000]) {
        const timerId = window.setTimeout(() => {
          void queryClient.invalidateQueries({
            queryKey: ['automation', 'files'],
          });
        }, waitMs);
        timersRef.current.push(timerId);
      }
    } catch (error) {
      pushToast({
        title: 'Gagal mengunggah berkas',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownloadReport = async (importId: number, format: ExportFormat) => {
    const key = `${importId}:${format}`;
    setDownloadingReportKey(key);
    try {
      await gradeService.downloadImportReport(importId, format);
      pushToast({ title: 'Laporan diunduh.', variant: 'success' });
    } catch (error) {
      pushToast({
        title: 'Gagal mengunduh laporan',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setDownloadingReportKey(null);
    }
  };

  const columns: ReadonlyArray<DataTableColumn<ImportedFile>> = [
    {
      id: 'filename',
      header: 'Berkas',
      isLead: true,
      cell: (row) => (
        <div>
          <strong className="block font-semibold text-ink">{row.filename}</strong>
          <span className="mt-0.5 block text-xs text-ink-muted">
            {row.kind === 'nilai' ? 'Nilai' : 'Presensi'},{' '}
            {row.class_label ?? 'beberapa kelas'},{' '}
            {row.source === 'folder' ? 'dibaca worker' : `diunggah ${row.user ?? ''}`}
          </span>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      id: 'rows',
      header: 'Baris',
      numeric: true,
      cell: (row) => `${row.valid_rows} dari ${row.total_rows}`,
    },
    {
      id: 'created_at',
      header: 'Waktu',
      cell: (row) => formatDateTime(row.created_at),
    },
  ];

  const folder = filesQuery.data?.meta.folder;
  const waiting = filesQuery.data?.meta.waiting ?? [];

  return (
    <div className="space-y-4">
      <Card padded className="space-y-3">
        <DropZone
          accept=".xlsx,.csv"
          hint="Excel atau CSV. Nilai: Kode MK, Kelas, NIM, lalu kolom komponen seperti Tugas, UTS, UAS. Presensi: Kode MK, Kelas, NIM, Pertemuan, Status."
          disabled={isUploading}
          onFileSelect={(file) => void handleUploadFile(file)}
        />
        {folder && (
          <p className="text-xs text-ink-muted">
            Folder masuk di server:{' '}
            <code className="rounded bg-sunken px-1.5 py-0.5 font-mono text-ink">
              {folder}
            </code>
            .{' '}
            {waiting.length > 0
              ? `Menunggu worker: ${waiting.join(', ')}.`
              : 'Tidak ada berkas yang menunggu.'}
          </p>
        )}
      </Card>

      <DataTable
        data={filesQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        isLoading={filesQuery.isLoading}
        isFetching={filesQuery.isFetching}
        error={filesQuery.error}
        onRetry={() => {
          void filesQuery.refetch();
        }}
        meta={filesQuery.data?.meta}
        onPageChange={setPage}
        emptyTitle="Belum ada berkas"
        emptyDescription="Unggah berkas nilai atau presensi, atau letakkan langsung di folder masuk."
        renderActions={(row) => (
          <>
            {row.errors.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Catatan ${row.filename}`}
                onClick={() => setErrorsModalFile(row)}
              >
                {row.errors.length} catatan
              </Button>
            )}
            {row.report && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  isLoading={downloadingReportKey === `${row.id}:pdf`}
                  leftIcon={<FileText className="h-3.5 w-3.5" />}
                  onClick={() => void handleDownloadReport(row.id, 'pdf')}
                >
                  PDF
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  isLoading={downloadingReportKey === `${row.id}:xlsx`}
                  leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
                  onClick={() => void handleDownloadReport(row.id, 'xlsx')}
                >
                  Excel
                </Button>
              </>
            )}
          </>
        )}
      />

      <Modal
        open={Boolean(errorsModalFile)}
        onClose={() => setErrorsModalFile(null)}
        title={errorsModalFile?.filename ?? 'Catatan berkas'}
        size="md"
        footer={
          <Button variant="secondary" onClick={() => setErrorsModalFile(null)}>
            Tutup
          </Button>
        }
      >
        {errorsModalFile && <ImportErrorsList errors={errorsModalFile.errors} />}
      </Modal>
    </div>
  );
}

function AutomationRunsTab() {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<AutomationRunStatus | ''>('');
  const [selectedRun, setSelectedRun] = useState<AutomationRun | null>(null);

  const params = {
    page,
    per_page: 10,
    status: statusFilter,
  };

  const runsQuery = useQuery({
    queryKey: queryKeys.automation.runs(params),
    queryFn: () => automationService.listRuns(params),
  });

  const columns: ReadonlyArray<DataTableColumn<AutomationRun>> = [
    {
      id: 'job_name',
      header: 'Job',
      isLead: true,
      cell: (row) => <strong className="font-semibold text-ink">{row.job_name}</strong>,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusBadge
          status={row.status}
          label={row.status === 'failed' ? 'Gagal' : undefined}
        />
      ),
    },
    {
      id: 'trigger',
      header: 'Pemicu',
      cell: (row) => TRIGGER_LABELS[row.trigger] ?? row.trigger,
    },
    {
      id: 'attempt',
      header: 'Percobaan',
      numeric: true,
      cell: (row) => row.attempt,
    },
    {
      id: 'started_at',
      header: 'Mulai',
      cell: (row) => formatDateTime(row.started_at),
    },
    {
      id: 'duration_ms',
      header: 'Durasi',
      numeric: true,
      cell: (row) =>
        row.duration_ms === null ? '-' : `${formatNumber(row.duration_ms)} ms`,
    },
  ];

  return (
    <div className="space-y-4">
      <DataTable
        data={runsQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        isLoading={runsQuery.isLoading}
        isFetching={runsQuery.isFetching}
        error={runsQuery.error}
        onRetry={() => {
          void runsQuery.refetch();
        }}
        filters={[
          {
            name: 'status',
            label: 'Semua status',
            value: statusFilter,
            options: RUN_STATUS_FILTER_OPTIONS,
            onChange: (val) => {
              setStatusFilter(val as AutomationRunStatus | '');
              setPage(1);
            },
          },
        ]}
        meta={runsQuery.data?.meta}
        onPageChange={setPage}
        emptyTitle="Belum ada eksekusi"
        emptyDescription="Riwayat muncul setelah worker berjalan."
        renderActions={(row) => (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Hasil ${row.job_name}`}
            leftIcon={<Info className="h-3.5 w-3.5" />}
            onClick={() => setSelectedRun(row)}
          >
            Hasil
          </Button>
        )}
      />

      <Modal
        open={Boolean(selectedRun)}
        onClose={() => setSelectedRun(null)}
        title={selectedRun?.job_name ?? 'Hasil eksekusi'}
        size="md"
        footer={
          <Button variant="secondary" onClick={() => setSelectedRun(null)}>
            Tutup
          </Button>
        }
      >
        {selectedRun && (
          <div className="space-y-4">
            <FactsList
              items={[
                [
                  'Status',
                  <StatusBadge
                    key="st"
                    status={selectedRun.status}
                    label={selectedRun.status === 'failed' ? 'Gagal' : undefined}
                  />,
                ],
                ['Selesai', formatDateTime(selectedRun.finished_at)],
                ['Diminta oleh', selectedRun.requested_by ?? 'Sistem'],
              ]}
              className="sm:grid-cols-3 lg:grid-cols-3"
            />
            <Notice variant={selectedRun.error ? 'danger' : 'info'}>
              {selectedRun.error ?? selectedRun.summary ?? 'Belum ada hasil.'}
            </Notice>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function AutomationPage() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);
  const pollTimerRef = useRef<number | null>(null);

  const [editingJob, setEditingJob] = useState<AutomationJob | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
      }
    };
  }, []);

  const overviewQuery = useQuery({
    queryKey: queryKeys.automation.overview(),
    queryFn: automationService.getOverview,
  });

  const form = useForm<JobScheduleFormValues>({
    resolver: zodResolver(jobScheduleSchema),
    defaultValues: {
      run_time: '06:00',
      interval_minutes: 15,
      max_retries: 2,
      retry_delay_seconds: 60,
      is_enabled: true,
    },
  });

  const updateJobMutation = useMutation({
    mutationFn: ({ id, values }: { id: number; values: JobScheduleFormValues }) =>
      automationService.updateJob(id, {
        is_enabled: values.is_enabled,
        run_time: editingJob?.schedule_type === 'daily' ? values.run_time : undefined,
        interval_minutes:
          editingJob?.schedule_type === 'interval' ? values.interval_minutes : undefined,
        max_retries: values.max_retries,
        retry_delay_seconds: values.retry_delay_seconds,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.automation.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      setEditingJob(null);
      pushToast({
        title: 'Jadwal disimpan. Worker membacanya dalam 10 detik.',
        variant: 'success',
      });
    },
    onError: (error) => {
      const mapped = applyServerErrorsToForm(error, form.setError, [
        'run_time',
        'interval_minutes',
        'max_retries',
        'retry_delay_seconds',
        'is_enabled',
      ]);
      if (!mapped) {
        setBannerError(error instanceof ApiError ? error.message : 'Gagal menyimpan jadwal.');
      }
    },
  });

  const runNowMutation = useMutation({
    mutationFn: (jobId: number) => automationService.runJobNow(jobId),
    onSuccess: async () => {
      const workerOnline = overviewQuery.data?.worker.online ?? false;
      await queryClient.invalidateQueries({
        queryKey: ['automation', 'runs'],
      });
      pushToast({
        title: workerOnline
          ? 'Permintaan dikirim ke worker.'
          : 'Permintaan masuk antrean. Job berjalan setelah worker aktif.',
        variant: 'success',
      });
      pollTimerRef.current = window.setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.automation.all });
      }, 7000);
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal menjalankan job',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  if (overviewQuery.isLoading) {
    return <PageSkeleton />;
  }

  if (overviewQuery.isError || !overviewQuery.data) {
    return (
      <ErrorState
        error={overviewQuery.error}
        onRetry={() => {
          void overviewQuery.refetch();
        }}
      />
    );
  }

  const { worker, jobs } = overviewQuery.data;

  const openEditJob = (job: AutomationJob) => {
    setBannerError(null);
    form.reset({
      run_time: job.run_time ?? '06:00',
      interval_minutes: job.interval_minutes ?? 15,
      max_retries: job.max_retries,
      retry_delay_seconds: job.retry_delay_seconds,
      is_enabled: job.is_enabled,
    });
    setEditingJob(job);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Otomatisasi"
        description="Job dijalankan oleh worker yang terpisah dari web."
      />

      <div className="space-y-2">
        <WorkerStatusBanner worker={worker} />
        {!worker.online && (
          <p className="text-xs text-ink-muted">
            Jalankan <code>scripts\start-worker.ps1</code>, atau pasang otomatis dengan{' '}
            <code>scripts\install-tasks.ps1</code>.
          </p>
        )}
      </div>

      <Tabs
        syncHash
        defaultKey="jadwal"
        items={[
          {
            key: 'jadwal',
            label: 'Jadwal',
            content: (
              <Card>
                {jobs.length > 0 ? (
                  <ul className="divide-y divide-line">
                    {jobs.map((job) => (
                      <li
                        key={job.id}
                        className="flex flex-col justify-between gap-4 px-5 py-4 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <h2 className="font-display text-base font-semibold text-ink">
                            {job.name}
                          </h2>
                          <p className="text-xs text-ink-muted">{job.description}</p>
                          <p className="text-xs font-medium text-ink">
                            {job.is_enabled
                              ? `${
                                  job.schedule_type === 'daily'
                                    ? `Setiap hari pukul ${job.run_time}`
                                    : `Setiap ${job.interval_minutes} menit`
                                }${
                                  worker.online && job.next_run_at
                                    ? `. Berikutnya ${formatDateTime(job.next_run_at)}`
                                    : ''
                                }`
                              : 'Jadwal dimatikan'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Ubah jadwal ${job.name}`}
                            leftIcon={<Clock className="h-3.5 w-3.5" />}
                            onClick={() => openEditJob(job)}
                          >
                            Ubah jadwal
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            aria-label={`Jalankan ${job.name}`}
                            isLoading={
                              runNowMutation.isPending && runNowMutation.variables === job.id
                            }
                            leftIcon={<Play className="h-3.5 w-3.5" />}
                            onClick={() => runNowMutation.mutate(job.id)}
                          >
                            Jalankan sekarang
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    title="Jadwal belum dibuat"
                    description="Jalankan perintah flask init-data."
                  />
                )}
              </Card>
            ),
          },
          {
            key: 'berkas',
            label: 'Berkas nilai dan presensi',
            content: <AutomationFilesTab />,
          },
          {
            key: 'riwayat',
            label: 'Riwayat eksekusi',
            content: <AutomationRunsTab />,
          },
        ]}
      />

      <Modal
        open={Boolean(editingJob)}
        onClose={() => setEditingJob(null)}
        title={editingJob ? `Jadwal ${editingJob.name}` : 'Ubah jadwal'}
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setEditingJob(null)}
              disabled={updateJobMutation.isPending}
            >
              Batal
            </Button>
            <Button
              variant="brand"
              type="submit"
              form="automation-job-form"
              isLoading={updateJobMutation.isPending}
            >
              Simpan jadwal
            </Button>
          </>
        }
      >
        <form
          id="automation-job-form"
          noValidate
          onSubmit={form.handleSubmit((values) => {
            if (!editingJob) return;
            setBannerError(null);
            updateJobMutation.mutate({ id: editingJob.id, values });
          })}
          className="space-y-4"
        >
          {bannerError && (
            <Notice variant="danger" role="alert">
              {bannerError}
            </Notice>
          )}

          {editingJob?.schedule_type === 'daily' ? (
            <Input
              label="Jam (WIB)"
              type="time"
              required
              error={form.formState.errors.run_time?.message}
              {...form.register('run_time')}
            />
          ) : (
            <Input
              label="Interval (menit)"
              type="number"
              required
              min={1}
              max={1440}
              error={form.formState.errors.interval_minutes?.message}
              {...form.register('interval_minutes')}
            />
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Percobaan ulang maksimal"
              type="number"
              required
              min={0}
              max={10}
              error={form.formState.errors.max_retries?.message}
              {...form.register('max_retries')}
            />

            <Input
              label="Jeda percobaan ulang (detik)"
              type="number"
              required
              min={5}
              max={3600}
              error={form.formState.errors.retry_delay_seconds?.message}
              {...form.register('retry_delay_seconds')}
            />
          </div>

          <Checkbox
            label="Jadwal aktif"
            description="Matikan bila job ini hanya ingin dijalankan secara manual."
            error={form.formState.errors.is_enabled?.message}
            {...form.register('is_enabled')}
          />
        </form>
      </Modal>
    </div>
  );
}
