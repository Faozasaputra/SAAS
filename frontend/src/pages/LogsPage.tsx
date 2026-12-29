import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useDebounce } from '@/hooks/useDebounce';
import { queryKeys } from '@/services/queryKeys';
import { systemService } from '@/services/systemService';
import type { ActivityLog, LogCategory } from '@/types/domain';
import { formatDateTime } from '@/utils/format';

const CATEGORY_MAP: Record<LogCategory, { variant: BadgeVariant; label: string }> = {
  login: { variant: 'info', label: 'Login' },
  crud: { variant: 'neutral', label: 'Data' },
  import: { variant: 'info', label: 'Import' },
  export: { variant: 'info', label: 'Export' },
  automation: { variant: 'success', label: 'Otomatisasi' },
  error: { variant: 'danger', label: 'Error' },
};

const CATEGORY_FILTER_OPTIONS = (Object.keys(CATEGORY_MAP) as LogCategory[]).map((key) => ({
  value: key,
  label: CATEGORY_MAP[key].label,
}));

export default function LogsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<LogCategory | ''>('');
  const [dateFilter, setDateFilter] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const params = {
    page,
    per_page: 30,
    q: debouncedSearch,
    category: categoryFilter,
    date: dateFilter || undefined,
  };

  const logsQuery = useQuery({
    queryKey: queryKeys.logs.list(params),
    queryFn: () => systemService.listLogs(params),
  });

  const columns: ReadonlyArray<DataTableColumn<ActivityLog>> = [
    {
      id: 'description',
      header: 'Aktivitas',
      isLead: true,
      cell: (row) => row.description,
    },
    {
      id: 'category',
      header: 'Kategori',
      cell: (row) => {
        const meta = CATEGORY_MAP[row.category] ?? {
          variant: 'neutral' as const,
          label: row.category,
        };
        return <Badge variant={meta.variant}>{meta.label}</Badge>;
      },
    },
    {
      id: 'actor',
      header: 'Pengguna',
      cell: (row) => row.actor,
    },
    {
      id: 'ip_address',
      header: 'Alamat IP',
      cell: (row) => <span className="font-mono text-xs">{row.ip_address ?? '-'}</span>,
    },
    {
      id: 'created_at',
      header: 'Waktu',
      cell: (row) => (
        <span className="tabular-nums text-xs">{formatDateTime(row.created_at)}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Log aktivitas"
        description="Catatan ini tidak bisa diubah dari aplikasi."
      />

      <DataTable
        data={logsQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        isLoading={logsQuery.isLoading}
        isFetching={logsQuery.isFetching}
        error={logsQuery.error}
        onRetry={() => {
          void logsQuery.refetch();
        }}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Cari pengguna atau aktivitas"
        filters={[
          {
            name: 'category',
            label: 'Semua kategori',
            value: categoryFilter,
            options: CATEGORY_FILTER_OPTIONS,
            onChange: (val) => {
              setCategoryFilter(val as LogCategory | '');
              setPage(1);
            },
          },
        ]}
        toolbarActions={
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Filter tanggal log"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-10 rounded-lg border border-line-strong bg-elevated px-3 py-2 text-sm text-ink"
            />
            {dateFilter && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDateFilter('');
                  setPage(1);
                }}
              >
                Reset tanggal
              </Button>
            )}
          </div>
        }
        hasActiveFilters={
          Boolean(search.trim()) || Boolean(categoryFilter) || Boolean(dateFilter)
        }
        meta={logsQuery.data?.meta}
        onPageChange={setPage}
        emptyTitle="Belum ada aktivitas"
      />
    </div>
  );
}
