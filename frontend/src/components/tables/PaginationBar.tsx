import { ChevronDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import type { SelectOption } from '@/components/ui/Select';
import { cn } from '@/utils/cn';

export interface TableFilterDef {
  name: string;
  label: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
}

export interface TableToolbarProps {
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  filters?: readonly TableFilterDef[];
  actions?: ReactNode;
  className?: string;
}

export function TableToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Cari data...',
  filters = [],
  actions,
  className,
}: TableToolbarProps) {
  const hasControls = Boolean(onSearchChange) || filters.length > 0 || Boolean(actions);
  if (!hasControls) return null;

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 border-b border-line px-4 py-3.5 sm:px-5',
        className,
      )}
    >
      {onSearchChange && (
        <div className="relative min-w-[220px] flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
          />
          <input
            type="search"
            value={searchValue ?? ''}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="min-h-10 w-full rounded-lg border border-line-strong bg-surface py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-subtle transition hover:border-brand/50"
          />
        </div>
      )}

      {filters.map((filter) => (
        <div key={filter.name} className="relative">
          <select
            aria-label={filter.label}
            value={filter.value}
            onChange={(event) => filter.onChange(event.target.value)}
            className="min-h-10 appearance-none rounded-lg border border-line-strong bg-surface py-2 pl-3.5 pr-9 text-sm font-medium text-ink transition hover:border-brand/50"
          >
            <option value="">{filter.label}</option>
            {filter.options.map((opt) => (
              <option key={String(opt.value)} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
          />
        </div>
      ))}

      {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export interface PaginationBarProps {
  page: number;
  perPage: number;
  total: number;
  pages: number;
  currentCount: number;
  onPageChange: (nextPage: number) => void;
}

export function PaginationBar({
  page,
  perPage,
  total,
  pages,
  currentCount,
  onPageChange,
}: PaginationBarProps) {
  if (total <= 0 || currentCount <= 0) return null;

  const from = (page - 1) * perPage + 1;
  const to = from + currentCount - 1;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-ink-muted sm:px-5 sm:text-sm">
      <span className="tabular-nums">
        {from} sampai {to} dari {total}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
        >
          Sebelumnya
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= pages}
          onClick={() => onPageChange(page + 1)}
          rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
        >
          Berikutnya
        </Button>
      </div>
    </div>
  );
}
