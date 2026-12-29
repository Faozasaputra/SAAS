import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Eye } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FactsList } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { alertService } from '@/services/alertService';
import { queryKeys } from '@/services/queryKeys';
import { useToastStore } from '@/stores/toastStore';
import type { AlertItem, AlertPriority, AlertStatus } from '@/types/domain';
import { formatDateTime } from '@/utils/format';

const OPEN_FILTER_OPTIONS = [
  { value: 'true', label: 'Masih terbuka' },
  { value: 'false', label: 'Riwayat selesai' },
] as const;

const PRIORITY_OPTIONS = [
  { value: 'critical', label: 'Critical' },
  { value: 'warning', label: 'Warning' },
  { value: 'information', label: 'Information' },
  { value: 'recovery', label: 'Recovery' },
] as const;

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'resolved', label: 'Resolved' },
] as const;

const resolveSchema = z.object({
  note: z.string().trim().max(255, 'Maksimal 255 karakter.'),
});

type ResolveFormValues = z.infer<typeof resolveSchema>;

export default function AlertsPage() {
  const { role, can } = useAuth();
  const isStudent = role === 'mahasiswa';
  const canManage = can('alerts.manage') && !isStudent;
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);
  const [searchParams, setSearchParams] = useSearchParams();

  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('-last_seen_at');
  const [search, setSearch] = useState('');
  const [openFilter, setOpenFilter] = useState<'' | 'true' | 'false'>('true');
  const [priorityFilter, setPriorityFilter] = useState<AlertPriority | ''>('');
  const [statusFilter, setStatusFilter] = useState<AlertStatus | ''>('');
  const debouncedSearch = useDebounce(search, 250);

  const [detailAlert, setDetailAlert] = useState<AlertItem | null>(null);
  const [resolveTarget, setResolveTarget] = useState<AlertItem | null>(null);

  const queryParams = {
    page,
    per_page: 20,
    sort,
    q: debouncedSearch,
    open: openFilter,
    priority: priorityFilter,
    status: statusFilter,
  };

  const alertsQuery = useQuery({
    queryKey: queryKeys.alerts.list(queryParams),
    queryFn: () => alertService.list(queryParams),
  });

  // Deep-link otomatis ?id=<alert_id> dari notifikasi / dashboard
  const deepLinkId = Number(searchParams.get('id') || 0);
  useEffect(() => {
    if (!Number.isFinite(deepLinkId) || deepLinkId <= 0) return undefined;
    let cancelled = false;
    alertService
      .getDetail(deepLinkId)
      .then((item) => {
        if (!cancelled) setDetailAlert(item);
      })
      .catch((error) => {
        if (!cancelled) {
          pushToast({
            title: 'Alert tidak ditemukan',
            description: error instanceof Error ? error.message : undefined,
            variant: 'danger',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [deepLinkId, pushToast]);

  const closeDetailModal = () => {
    setDetailAlert(null);
    if (searchParams.has('id')) {
      const next = new URLSearchParams(searchParams);
      next.delete('id');
      setSearchParams(next, { replace: true });
    }
  };

  const resolveForm = useForm<ResolveFormValues>({
    resolver: zodResolver(resolveSchema),
    defaultValues: { note: '' },
  });

  const invalidateAlerts = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.alerts.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
    ]);
  };

  const acknowledgeMutation = useMutation({
    mutationFn: (alertId: number) => alertService.acknowledge(alertId),
    onSuccess: async (updated) => {
      await invalidateAlerts();
      if (detailAlert?.id === updated.id) {
        setDetailAlert(updated);
      }
      pushToast({ title: 'Alert ditandai diketahui.', variant: 'success' });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal memperbarui status alert',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const resolveMutation = useMutation({
    mutationFn: ({ id, note }: { id: number; note: string }) =>
      alertService.resolve(id, note),
    onSuccess: async (updated) => {
      await invalidateAlerts();
      setResolveTarget(null);
      resolveForm.reset();
      if (detailAlert?.id === updated.id) {
        closeDetailModal();
      }
      pushToast({ title: 'Alert diselesaikan.', variant: 'success' });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal menyelesaikan alert',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const openResolveModal = (row: AlertItem) => {
    resolveForm.reset({ note: '' });
    setResolveTarget(row);
  };

  const columns: ReadonlyArray<DataTableColumn<AlertItem>> = [
    {
      id: 'title',
      header: 'Alert',
      isLead: true,
      cell: (row) => (
        <div>
          <button
            type="button"
            onClick={() => setDetailAlert(row)}
            className="text-left font-semibold text-ink hover:text-brand hover:underline"
          >
            {row.title}
          </button>
          <span className="mt-0.5 block text-xs text-ink-muted">{row.message}</span>
        </div>
      ),
    },
    {
      id: 'priority',
      header: 'Prioritas',
      cell: (row) => <StatusBadge status={row.priority} />,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      id: 'last_seen_at',
      header: 'Terdeteksi',
      sortKey: 'last_seen_at',
      cell: (row) => formatDateTime(row.last_seen_at),
    },
  ];

  const renderControls = (row: AlertItem) => {
    if (!canManage || row.status === 'resolved') return null;
    return (
      <>
        {row.status === 'active' && (
          <Button
            variant="ghost"
            size="sm"
            isLoading={
              acknowledgeMutation.isPending && acknowledgeMutation.variables === row.id
            }
            leftIcon={<Eye className="h-3.5 w-3.5" />}
            onClick={() => acknowledgeMutation.mutate(row.id)}
          >
            Tandai diketahui
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
          onClick={() => openResolveModal(row)}
        >
          Selesaikan
        </Button>
      </>
    );
  };

  const detailFacts: Array<readonly [string, string]> = [];
  if (detailAlert) {
    if (detailAlert.class_label) {
      detailFacts.push(['Kelas', detailAlert.class_label]);
    }
    detailFacts.push(
      ['Pertama terdeteksi', formatDateTime(detailAlert.created_at)],
      ['Terakhir terdeteksi', formatDateTime(detailAlert.last_seen_at)],
      ['Jumlah deteksi', `${detailAlert.occurrences} kali`],
    );
    if (detailAlert.acknowledged_by) {
      detailFacts.push([
        'Diketahui oleh',
        `${detailAlert.acknowledged_by}, ${formatDateTime(detailAlert.acknowledged_at)}`,
      ]);
    }
    if (detailAlert.resolved_at) {
      detailFacts.push([
        'Selesai',
        `${detailAlert.resolved_by ?? 'Otomatis'}, ${formatDateTime(detailAlert.resolved_at)}`,
      ]);
    }
    if (detailAlert.resolution_note) {
      detailFacts.push(['Catatan', detailAlert.resolution_note]);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Alert"
        description={
          isStudent
            ? 'Peringatan tentang kehadiran dan nilai Anda.'
            : 'Alert tertutup otomatis saat kondisinya pulih.'
        }
      />

      <DataTable
        data={alertsQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        isLoading={alertsQuery.isLoading}
        isFetching={alertsQuery.isFetching}
        error={alertsQuery.error}
        onRetry={() => {
          void alertsQuery.refetch();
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
        searchPlaceholder="Cari alert"
        filters={[
          {
            name: 'open',
            label: 'Terbuka dan riwayat',
            value: openFilter,
            options: OPEN_FILTER_OPTIONS,
            onChange: (val) => {
              setOpenFilter(val as '' | 'true' | 'false');
              setPage(1);
            },
          },
          {
            name: 'priority',
            label: 'Semua prioritas',
            value: priorityFilter,
            options: PRIORITY_OPTIONS,
            onChange: (val) => {
              setPriorityFilter(val as AlertPriority | '');
              setPage(1);
            },
          },
          {
            name: 'status',
            label: 'Semua status',
            value: statusFilter,
            options: STATUS_OPTIONS,
            onChange: (val) => {
              setStatusFilter(val as AlertStatus | '');
              setPage(1);
            },
          },
        ]}
        hasActiveFilters={
          Boolean(search.trim()) ||
          Boolean(priorityFilter) ||
          Boolean(statusFilter) ||
          openFilter === 'false'
        }
        meta={alertsQuery.data?.meta}
        onPageChange={setPage}
        emptyTitle="Tidak ada alert"
        emptyDescription="Sistem memeriksa kondisi secara berkala."
        renderActions={canManage ? (row) => renderControls(row) : undefined}
      />

      {/* Modal Detail Alert */}
      <Modal
        open={Boolean(detailAlert)}
        onClose={closeDetailModal}
        title={detailAlert?.title ?? 'Detail alert'}
        size="md"
        footer={
          <>
            {detailAlert && renderControls(detailAlert)}
            <Button variant="secondary" onClick={closeDetailModal}>
              Tutup
            </Button>
          </>
        }
      >
        {detailAlert && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={detailAlert.priority} />
              <StatusBadge status={detailAlert.status} />
            </div>
            <p className="text-sm leading-relaxed text-ink">{detailAlert.message}</p>
            <FactsList items={detailFacts} className="sm:grid-cols-2 lg:grid-cols-2" />
          </div>
        )}
      </Modal>

      {/* Modal Selesaikan Alert */}
      <Modal
        open={Boolean(resolveTarget)}
        onClose={() => setResolveTarget(null)}
        title="Selesaikan alert"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setResolveTarget(null)}
              disabled={resolveMutation.isPending}
            >
              Batal
            </Button>
            <Button
              variant="brand"
              type="submit"
              form="resolve-alert-form"
              isLoading={resolveMutation.isPending}
            >
              Selesaikan
            </Button>
          </>
        }
      >
        <form
          id="resolve-alert-form"
          noValidate
          onSubmit={resolveForm.handleSubmit((values) => {
            if (!resolveTarget) return;
            resolveMutation.mutate({ id: resolveTarget.id, note: values.note });
          })}
          className="space-y-4"
        >
          <Input
            label="Catatan penanganan"
            maxLength={255}
            hint="Contoh: mahasiswa sudah dihubungi."
            error={resolveForm.formState.errors.note?.message}
            {...resolveForm.register('note')}
          />
        </form>
      </Modal>
    </div>
  );
}
