import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  History,
  RotateCw,
  Search,
  Settings2,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, FactsList, Notice } from '@/components/ui/Card';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { notificationService } from '@/services/notificationService';
import { queryKeys } from '@/services/queryKeys';
import { useToastStore } from '@/stores/toastStore';
import type {
  DeliveryStatus,
  EmailDelivery,
  EmailDeliveryDetail,
  NotificationCategory,
  NotificationItem,
} from '@/types/domain';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/format';

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  kehadiran: 'Kehadiran',
  nilai: 'Nilai',
  tugas: 'Tugas',
  sistem: 'Sistem',
};

const DELIVERY_STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'sent', label: 'Sent' },
  { value: 'retrying', label: 'Retrying' },
  { value: 'failed', label: 'Failed' },
] as const;

function NotificationsInboxSection() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);

  const [page, setPage] = useState(1);
  const [unreadView, setUnreadView] = useState<'' | 'true' | 'false'>('');
  const [categoryFilter, setCategoryFilter] = useState<NotificationCategory | ''>('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [confirmDeleteSelected, setConfirmDeleteSelected] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const params = {
    page,
    per_page: 20,
    q: debouncedSearch,
    category: categoryFilter,
    unread: unreadView,
  };

  const inboxQuery = useQuery({
    queryKey: queryKeys.notifications.list(params),
    queryFn: () => notificationService.list(params),
  });

  const rows = inboxQuery.data?.data ?? [];
  const meta = inboxQuery.data?.meta;
  const counts = meta?.counts ?? { all: 0, unread: 0, read: 0 };

  const invalidateInbox = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });

  const toggleReadOneMutation = useMutation({
    mutationFn: ({ id, read }: { id: number; read: boolean }) =>
      notificationService.setRead(id, read),
    onSuccess: () => void invalidateInbox(),
  });

  const deleteOneMutation = useMutation({
    mutationFn: (id: number) => notificationService.remove(id),
    onSuccess: async (_, deletedId) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(deletedId);
        return next;
      });
      await invalidateInbox();
      pushToast({ title: 'Notifikasi dihapus.', variant: 'success' });
    },
  });

  const bulkMutation = useMutation({
    mutationFn: notificationService.bulk,
    onSuccess: async (res, vars) => {
      setSelectedIds(new Set());
      setConfirmDeleteSelected(false);
      setConfirmClearAll(false);
      await invalidateInbox();
      if (vars.all && vars.action === 'read') {
        pushToast({ title: 'Semua notifikasi ditandai dibaca.', variant: 'success' });
      } else if (vars.action === 'delete') {
        pushToast({ title: `${res.changed} notifikasi dihapus.`, variant: 'success' });
      } else {
        pushToast({ title: `${res.changed} notifikasi diperbarui.`, variant: 'success' });
      }
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal memproses notifikasi',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const allOnPageSelected =
    rows.length > 0 && rows.every((row) => selectedIds.has(row.id));

  const toggleSelectAllOnPage = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const row of rows) {
        if (checked) next.add(row.id);
        else next.delete(row.id);
      }
      return next;
    });
  };

  const toggleRowSelection = (id: number, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const subViews = [
    { key: '' as const, label: 'Semua', tally: counts.all },
    { key: 'true' as const, label: 'Belum dibaca', tally: counts.unread },
    { key: 'false' as const, label: 'Sudah dibaca', tally: counts.read },
  ];

  return (
    <div className="space-y-4">
      {/* Sub-tab Semua / Belum dibaca / Sudah dibaca */}
      <div role="tablist" aria-label="Filter status baca" className="flex flex-wrap gap-2">
        {subViews.map((view) => {
          const active = unreadView === view.key;
          return (
            <button
              key={view.label}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setUnreadView(view.key);
                setSelectedIds(new Set());
                setPage(1);
              }}
              className={cn(
                'inline-flex min-h-9 items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition',
                active
                  ? 'border-brand bg-brand-soft text-brand-ink'
                  : 'border-line bg-surface text-ink-muted hover:text-ink',
              )}
            >
              {view.label}
              <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] tabular-nums">
                {view.tally}
              </span>
            </button>
          );
        })}
      </div>

      <Card className="overflow-hidden">
        {/* Toolbar Pencarian, Kategori & Aksi Semua */}
        <div className="flex flex-wrap items-center gap-2.5 border-b border-line px-4 py-3.5 sm:px-5">
          <div className="relative min-w-[200px] flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="search"
              aria-label="Cari notifikasi"
              placeholder="Cari notifikasi"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="min-h-10 w-full rounded-lg border border-line-strong bg-elevated py-2 pl-9 pr-3 text-sm text-ink"
            />
          </div>

          <select
            aria-label="Kategori"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value as NotificationCategory | '');
              setPage(1);
            }}
            className="min-h-10 rounded-lg border border-line-strong bg-elevated px-3 py-2 text-sm text-ink"
          >
            <option value="">Semua kategori</option>
            {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>

          <Button
            variant="secondary"
            size="sm"
            disabled={counts.unread === 0}
            leftIcon={<CheckCheck className="h-3.5 w-3.5" />}
            onClick={() => bulkMutation.mutate({ action: 'read', all: true })}
          >
            Tandai semua dibaca
          </Button>

          <Button
            variant="secondary"
            size="sm"
            disabled={counts.all === 0}
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            onClick={() => setConfirmClearAll(true)}
          >
            Hapus semua
          </Button>
        </div>

        {/* Baris Pilihan Massal */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-sunken/40 px-4 py-2.5 sm:px-5">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-ink">
            <input
              type="checkbox"
              checked={allOnPageSelected}
              onChange={(e) => toggleSelectAllOnPage(e.target.checked)}
              className="h-4 w-4 rounded border-line-strong accent-emerald-600"
            />
            <span>
              {selectedIds.size > 0
                ? `${selectedIds.size} dipilih`
                : 'Pilih semua di halaman ini'}
            </span>
          </label>

          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  bulkMutation.mutate({
                    action: 'read',
                    items: Array.from(selectedIds).map((id) => ({ id })),
                  })
                }
              >
                Tandai dibaca
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  bulkMutation.mutate({
                    action: 'unread',
                    items: Array.from(selectedIds).map((id) => ({ id })),
                  })
                }
              >
                Tandai belum dibaca
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => setConfirmDeleteSelected(true)}
              >
                Hapus terpilih
              </Button>
            </div>
          )}
        </div>

        {inboxQuery.isLoading ? (
          <div className="space-y-3 p-4">
            <div className="h-16 animate-pulse rounded-xl bg-sunken" />
            <div className="h-16 animate-pulse rounded-xl bg-sunken" />
            <div className="h-16 animate-pulse rounded-xl bg-sunken" />
          </div>
        ) : inboxQuery.isError ? (
          <ErrorState
            error={inboxQuery.error}
            onRetry={() => {
              void inboxQuery.refetch();
            }}
          />
        ) : rows.length === 0 ? (
          debouncedSearch || categoryFilter ? (
            <EmptyState
              title="Tidak ada yang cocok"
              description="Ubah kata kunci atau kategori."
            />
          ) : (
            <EmptyState
              title={
                unreadView === 'true' ? 'Semua sudah dibaca' : 'Belum ada notifikasi'
              }
              description="Kabar tentang kehadiran, nilai, dan tugas akan muncul di sini."
            />
          )
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((row: NotificationItem) => {
              const isUnread = !row.read_at;
              return (
                <li
                  key={row.id}
                  className={cn(
                    'flex flex-wrap items-start gap-3.5 px-4 py-3.5 transition sm:flex-nowrap sm:px-5',
                    isUnread ? 'bg-brand-soft/25' : 'hover:bg-sunken/40',
                  )}
                >
                  <input
                    type="checkbox"
                    aria-label={`Pilih ${row.title}`}
                    checked={selectedIds.has(row.id)}
                    onChange={(e) => toggleRowSelection(row.id, e.target.checked)}
                    className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-line-strong accent-emerald-600"
                  />

                  <span
                    aria-hidden="true"
                    className={cn(
                      'mt-2 h-2 w-2 shrink-0 rounded-full',
                      isUnread ? 'bg-brand' : 'bg-transparent',
                    )}
                  />

                  <div className="min-w-0 flex-1 space-y-1">
                    {row.link ? (
                      <Link
                        to={row.link}
                        onClick={() => {
                          if (!row.read_at) {
                            toggleReadOneMutation.mutate({ id: row.id, read: true });
                          }
                        }}
                        className="block text-sm font-semibold text-ink hover:text-brand hover:underline"
                      >
                        {row.title}
                      </Link>
                    ) : (
                      <strong className="block text-sm font-semibold text-ink">
                        {row.title}
                      </strong>
                    )}

                    <p className="text-xs leading-relaxed text-ink-muted">{row.body}</p>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-ink-muted">
                      {(row.priority === 'critical' || row.priority === 'warning') && (
                        <StatusBadge
                          status={row.priority}
                          label={row.priority === 'critical' ? 'Penting' : 'Peringatan'}
                        />
                      )}
                      <span>{CATEGORY_LABELS[row.category]}</span>
                      <span>· Dari {row.source ?? 'Sistem'}</span>
                      <span>· {formatDateTime(row.created_at)}</span>
                      <span className="sr-only">
                        {row.read_at ? 'Sudah dibaca' : 'Belum dibaca'}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`${row.read_at ? 'Tandai belum dibaca' : 'Tandai dibaca'}: ${row.title}`}
                      onClick={() =>
                        toggleReadOneMutation.mutate({
                          id: row.id,
                          read: Boolean(row.read_at) ? false : true,
                        })
                      }
                    >
                      {row.read_at ? 'Tandai belum dibaca' : 'Tandai dibaca'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Hapus ${row.title}`}
                      title="Hapus"
                      onClick={() => deleteOneMutation.mutate(row.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-ink-muted hover:text-red-600" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {meta && rows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-ink-muted sm:px-5">
            <span>{meta.total} notifikasi</span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={meta.page <= 1}
                leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                onClick={() => {
                  setSelectedIds(new Set());
                  setPage((p) => Math.max(1, p - 1));
                }}
              >
                Sebelumnya
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={meta.page >= meta.pages}
                rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                onClick={() => {
                  setSelectedIds(new Set());
                  setPage((p) => p + 1);
                }}
              >
                Berikutnya
              </Button>
            </div>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirmDeleteSelected}
        onClose={() => setConfirmDeleteSelected(false)}
        onConfirm={() =>
          bulkMutation.mutate({
            action: 'delete',
            items: Array.from(selectedIds).map((id) => ({ id })),
          })
        }
        isLoading={bulkMutation.isPending}
        title="Hapus notifikasi"
        message={`${selectedIds.size} notifikasi terpilih akan dihapus permanen.`}
        confirmLabel="Hapus terpilih"
      />

      <ConfirmDialog
        open={confirmClearAll}
        onClose={() => setConfirmClearAll(false)}
        onConfirm={() => bulkMutation.mutate({ action: 'delete', all: true })}
        isLoading={bulkMutation.isPending}
        title="Hapus semua notifikasi"
        message="Seluruh notifikasi Anda akan dihapus permanen, termasuk yang tidak tampil di halaman ini. Riwayat alert tetap ada."
        confirmLabel="Hapus semua"
      />
    </div>
  );
}

function EmailDeliveriesSection() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);

  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('-created_at');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<DeliveryStatus | ''>('');
  const debouncedSearch = useDebounce(search, 250);

  const [detailDelivery, setDetailDelivery] = useState<EmailDeliveryDetail | null>(null);
  const [loadingDetailId, setLoadingDetailId] = useState<number | null>(null);

  const params = {
    page,
    per_page: 20,
    sort,
    q: debouncedSearch,
    status: statusFilter,
  };

  const deliveriesQuery = useQuery({
    queryKey: queryKeys.notifications.deliveries(params),
    queryFn: () => notificationService.listDeliveries(params),
  });

  const retryMutation = useMutation({
    mutationFn: (id: number) => notificationService.retryDelivery(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['notifications', 'deliveries'],
      });
      pushToast({ title: 'Email masuk antrean.', variant: 'success' });
    },
    onError: (error) => {
      pushToast({
        title: 'Gagal mengantrekan ulang email',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const openHistory = async (id: number) => {
    setLoadingDetailId(id);
    try {
      const detail = await notificationService.getDeliveryDetail(id);
      setDetailDelivery(detail);
    } catch (error) {
      pushToast({
        title: 'Gagal memuat riwayat pengiriman',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setLoadingDetailId(null);
    }
  };

  const columns: ReadonlyArray<DataTableColumn<EmailDelivery>> = [
    {
      id: 'recipient',
      header: 'Penerima',
      isLead: true,
      cell: (row) => (
        <div>
          <strong className="block font-semibold text-ink">{row.recipient}</strong>
          <span className="mt-0.5 block text-xs text-ink-muted">{row.title}</span>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      id: 'attempts',
      header: 'Percobaan',
      numeric: true,
      cell: (row) => row.attempts,
    },
    {
      id: 'created_at',
      header: 'Dibuat',
      sortKey: 'created_at',
      cell: (row) => formatDateTime(row.created_at),
    },
    {
      id: 'next_attempt_at',
      header: 'Coba lagi',
      cell: (row) => formatDateTime(row.next_attempt_at),
    },
  ];

  const smtpConfigured = deliveriesQuery.data?.meta.smtp_configured ?? true;

  return (
    <div className="space-y-4">
      {!smtpConfigured && (
        <Notice variant="warning">
          SMTP belum diatur di berkas <code>.env</code>. Email menunggu dengan status Pending dan
          terkirim setelah SMTP aktif.
        </Notice>
      )}

      <DataTable
        data={deliveriesQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        isLoading={deliveriesQuery.isLoading}
        isFetching={deliveriesQuery.isFetching}
        error={deliveriesQuery.error}
        onRetry={() => {
          void deliveriesQuery.refetch();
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
        searchPlaceholder="Cari penerima atau judul"
        filters={[
          {
            name: 'status',
            label: 'Semua status',
            value: statusFilter,
            options: DELIVERY_STATUS_OPTIONS,
            onChange: (val) => {
              setStatusFilter(val as DeliveryStatus | '');
              setPage(1);
            },
          },
        ]}
        meta={deliveriesQuery.data?.meta}
        onPageChange={setPage}
        emptyTitle="Belum ada email"
        emptyDescription="Email dibuat saat ada alert Critical atau Warning."
        renderActions={(row) => (
          <>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Riwayat email ${row.recipient}`}
              isLoading={loadingDetailId === row.id}
              leftIcon={<History className="h-3.5 w-3.5" />}
              onClick={() => void openHistory(row.id)}
            >
              Riwayat
            </Button>
            {(row.status === 'failed' || row.status === 'retrying') && (
              <Button
                variant="secondary"
                size="sm"
                isLoading={
                  retryMutation.isPending && retryMutation.variables === row.id
                }
                leftIcon={<RotateCw className="h-3.5 w-3.5" />}
                onClick={() => retryMutation.mutate(row.id)}
              >
                Kirim ulang
              </Button>
            )}
          </>
        )}
      />

      <Modal
        open={Boolean(detailDelivery)}
        onClose={() => setDetailDelivery(null)}
        title="Riwayat pengiriman"
        size="md"
        footer={
          <Button variant="secondary" onClick={() => setDetailDelivery(null)}>
            Tutup
          </Button>
        }
      >
        {detailDelivery && (
          <div className="space-y-4">
            <FactsList
              items={[
                ['Penerima', detailDelivery.recipient],
                ['Status', <StatusBadge key="st" status={detailDelivery.status} />],
                ['Terkirim', formatDateTime(detailDelivery.sent_at)],
              ]}
              className="sm:grid-cols-3 lg:grid-cols-3"
            />

            <p className="whitespace-pre-line rounded-xl border border-line bg-sunken/50 p-3.5 text-xs leading-relaxed text-ink">
              {detailDelivery.body}
            </p>

            {detailDelivery.logs.length > 0 ? (
              <ul className="divide-y divide-line text-xs">
                {detailDelivery.logs.map((log) => (
                  <li
                    key={log.attempt}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant={log.error ? 'danger' : 'success'}>
                        {log.status}
                      </Badge>
                      <span className="text-ink">
                        Percobaan {log.attempt}.{' '}
                        {log.error ?? 'Diterima server email.'}
                      </span>
                    </div>
                    <span className="text-ink-muted">{formatDateTime(log.at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-ink-muted">Belum ada percobaan.</p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function NotificationsPage() {
  const { can } = useAuth();
  const canManageEmails = can('notifications.manage');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifikasi"
        description="Terbaru lebih dulu. Suara dan notifikasi browser diatur di halaman Profil."
        actions={
          <Link
            to="/profil#preferensi"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line-strong bg-elevated px-4 py-2 text-sm font-semibold text-ink transition hover:bg-sunken"
          >
            <Settings2 className="h-4 w-4 text-brand" aria-hidden="true" />
            Atur suara dan izin
          </Link>
        }
      />

      {canManageEmails ? (
        <Tabs
          syncHash
          defaultKey="masuk"
          items={[
            {
              key: 'masuk',
              label: 'Kotak masuk',
              content: <NotificationsInboxSection />,
            },
            {
              key: 'email',
              label: 'Pengiriman email',
              content: <EmailDeliveriesSection />,
            },
          ]}
        />
      ) : (
        <NotificationsInboxSection />
      )}
    </div>
  );
}
