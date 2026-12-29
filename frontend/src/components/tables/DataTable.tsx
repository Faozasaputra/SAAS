import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import type { PageMeta } from '@/types/api';
import { cn } from '@/utils/cn';
import { PaginationBar, TableToolbar, type TableFilterDef } from './PaginationBar';

export interface DataTableColumn<T> {
  id: string;
  header: string;
  mobileLabel?: string;
  cell: (row: T) => ReactNode;
  /**
   * Nama kolom sort di API Flask (mis. "nim", "name", "due_at").
   * Klik berulang akan beralih antara ascending ("name") dan descending ("-name").
   */
  sortKey?: string;
  numeric?: boolean;
  isLead?: boolean;
  wide?: boolean;
  className?: string;
}

export interface DataTableProps<T> {
  data: T[];
  columns: ReadonlyArray<DataTableColumn<T>>;
  getRowId: (row: T, index: number) => string;
  renderActions?: (row: T) => ReactNode;
  isLoading?: boolean;
  isFetching?: boolean;
  error?: unknown;
  onRetry?: () => void;
  sort?: string;
  onSortChange?: (nextSort: string) => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  filters?: readonly TableFilterDef[];
  toolbarActions?: ReactNode;
  meta?: PageMeta;
  onPageChange?: (nextPage: number) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  hasActiveFilters?: boolean;
  className?: string;
}

interface ColumnCustomMeta {
  headerText: string;
  mobileLabel: string;
  sortKey?: string;
  numeric?: boolean;
  isLead?: boolean;
  wide?: boolean;
  isActions?: boolean;
  className?: string;
}

export function DataTable<T>({
  data,
  columns,
  getRowId,
  renderActions,
  isLoading = false,
  isFetching = false,
  error,
  onRetry,
  sort,
  onSortChange,
  searchValue,
  onSearchChange,
  searchPlaceholder,
  filters = [],
  toolbarActions,
  meta,
  onPageChange,
  emptyTitle = 'Belum ada data',
  emptyDescription,
  emptyAction,
  hasActiveFilters,
  className,
}: DataTableProps<T>) {
  const columnDefs = useMemo<ColumnDef<T>[]>(() => {
    const mapped: ColumnDef<T>[] = columns.map((col) => ({
      id: col.id,
      header: () => col.header,
      cell: ({ row }) => col.cell(row.original),
      meta: {
        headerText: col.header,
        mobileLabel: col.mobileLabel ?? col.header,
        sortKey: col.sortKey,
        numeric: col.numeric,
        isLead: col.isLead,
        wide: col.wide,
        className: col.className,
      } satisfies ColumnCustomMeta,
    }));

    if (renderActions) {
      mapped.push({
        id: '__actions__',
        header: () => <span className="sr-only">Tindakan</span>,
        cell: ({ row }) => renderActions(row.original),
        meta: {
          headerText: 'Tindakan',
          mobileLabel: 'Tindakan',
          isActions: true,
        } satisfies ColumnCustomMeta,
      });
    }

    return mapped;
  }, [columns, renderActions]);

  const table = useReactTable({
    data,
    columns: columnDefs,
    getRowId: (originalRow, index) => getRowId(originalRow, index),
    getCoreRowModel: getCoreRowModel(),
  });

  const isFiltered =
    hasActiveFilters ??
    (Boolean(searchValue && searchValue.trim()) || filters.some((item) => Boolean(item.value)));

  const toggleSort = (sortKey: string) => {
    if (!onSortChange) return;
    const next = sort === sortKey ? `-${sortKey}` : sortKey;
    onSortChange(next);
  };

  const rows = table.getRowModel().rows;

  return (
    <Card className={cn('overflow-hidden', className)}>
      <TableToolbar
        searchValue={searchValue}
        onSearchChange={onSearchChange}
        searchPlaceholder={searchPlaceholder}
        filters={filters}
        actions={toolbarActions}
      />

      {error && !isLoading ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : !isLoading && rows.length === 0 ? (
        isFiltered ? (
          <EmptyState
            title="Tidak ada yang cocok"
            description="Ubah kata kunci pencarian atau pilihan filter Anda."
          />
        ) : (
          <EmptyState
            title={emptyTitle}
            description={emptyDescription}
            action={emptyAction}
          />
        )
      ) : (
        <>
          {/* Mode Tabel Desktop & Tablet (>= md) */}
          <div className="hidden overflow-x-auto md:block">
            <table
              aria-busy={isLoading || isFetching || undefined}
              className="w-full border-collapse text-sm"
            >
              <thead>
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id} className="border-b border-line bg-sunken/80">
                    {headerGroup.headers.map((header) => {
                      const colMeta = header.column.columnDef.meta as ColumnCustomMeta | undefined;
                      const sortKey = colMeta?.sortKey;
                      const isSorted = sortKey && sort?.replace(/^-/, '') === sortKey;
                      const isDesc = Boolean(isSorted && sort?.startsWith('-'));

                      return (
                        <th
                          key={header.id}
                          scope="col"
                          className={cn(
                            'whitespace-nowrap px-4 py-3 text-xs font-semibold text-ink-muted',
                            colMeta?.numeric ? 'text-right' : 'text-left',
                            colMeta?.isActions && 'text-right',
                            colMeta?.className,
                          )}
                        >
                          {sortKey && onSortChange ? (
                            <button
                              type="button"
                              aria-pressed={Boolean(isSorted)}
                              onClick={() => toggleSort(sortKey)}
                              className={cn(
                                'inline-flex items-center gap-1.5 font-semibold transition hover:text-ink',
                                isSorted && 'text-ink',
                              )}
                            >
                              {flexRender(header.column.columnDef.header, header.getContext())}
                              {isSorted ? (
                                isDesc ? (
                                  <ArrowDown className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                                ) : (
                                  <ArrowUp className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                                )
                              ) : (
                                <ArrowUpDown className="h-3.5 w-3.5 opacity-45" aria-hidden="true" />
                              )}
                            </button>
                          ) : (
                            flexRender(header.column.columnDef.header, header.getContext())
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>

              <tbody className={cn(isFetching && !isLoading && 'opacity-70 transition-opacity')}>
                {isLoading ? (
                  <TableSkeleton columns={columnDefs.length} rows={6} />
                ) : (
                  rows.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-line transition-colors last:border-b-0 hover:bg-sunken/55"
                    >
                      {row.getVisibleCells().map((cell) => {
                        const colMeta = cell.column.columnDef.meta as ColumnCustomMeta | undefined;
                        return (
                          <td
                            key={cell.id}
                            data-label={colMeta?.mobileLabel}
                            className={cn(
                              'px-4 py-3 align-middle text-ink',
                              colMeta?.numeric && 'text-right tabular-nums',
                              colMeta?.isActions && 'text-right',
                              colMeta?.className,
                            )}
                          >
                            {colMeta?.isActions ? (
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                {flexRender(cell.column.columnDef.cell, cell.getContext())}
                              </div>
                            ) : (
                              (flexRender(cell.column.columnDef.cell, cell.getContext()) ?? '-')
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Mode Kartu Tumpuk Responsif Mobile (< md) — Bebas Horizontal Overflow */}
          <div className="divide-y divide-line md:hidden" aria-busy={isLoading || isFetching || undefined}>
            {isLoading ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="h-24 animate-pulse rounded-xl bg-sunken" />
                ))}
              </div>
            ) : (
              rows.map((row) => (
                <div key={row.id} className="space-y-2 px-4 py-3.5">
                  {row.getVisibleCells().map((cell) => {
                    const colMeta = cell.column.columnDef.meta as ColumnCustomMeta | undefined;
                    const rendered = flexRender(cell.column.columnDef.cell, cell.getContext());

                    if (colMeta?.isLead) {
                      return (
                        <div key={cell.id} className="text-sm font-semibold text-ink">
                          {rendered}
                        </div>
                      );
                    }

                    if (colMeta?.isActions) {
                      return (
                        <div key={cell.id} className="flex flex-wrap items-center gap-1.5 pt-1.5">
                          {rendered}
                        </div>
                      );
                    }

                    return (
                      <div
                        key={cell.id}
                        className={cn(
                          'gap-3 text-xs',
                          colMeta?.wide
                            ? 'block space-y-1 text-left'
                            : 'flex items-center justify-between text-right',
                        )}
                      >
                        <span className="shrink-0 font-medium text-ink-muted">
                          {colMeta?.mobileLabel}
                        </span>
                        <span className={cn('min-w-0 break-words text-ink', colMeta?.numeric && 'tabular-nums')}>
                          {rendered ?? '-'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {meta && onPageChange && !isLoading && (
            <PaginationBar
              page={meta.page}
              perPage={meta.per_page}
              total={meta.total}
              pages={meta.pages}
              currentCount={rows.length}
              onPageChange={onPageChange}
            />
          )}
        </>
      )}
    </Card>
  );
}

/**
 * Helper paginasi & pencarian lokal di sisi browser untuk endpoint yang mengembalikan
 * seluruh baris semester aktif sekaligus (seperti GET /api/grades dan GET /api/attendance).
 */
export function paginateLocalRows<T>(
  allRows: readonly T[],
  options: {
    page: number;
    perPage?: number;
    query?: string;
    matchQuery?: (row: T, loweredQuery: string) => boolean;
  },
): { rows: T[]; meta: PageMeta } {
  const perPage = options.perPage ?? 20;
  const trimmed = options.query?.trim().toLowerCase() ?? '';
  const filtered =
    trimmed && options.matchQuery
      ? allRows.filter((row) => options.matchQuery!(row, trimmed))
      : [...allRows];
  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const safePage = Math.min(Math.max(1, options.page), pages);
  const start = (safePage - 1) * perPage;

  return {
    rows: filtered.slice(start, start + perPage),
    meta: {
      page: safePage,
      per_page: perPage,
      total,
      pages,
    },
  };
}
