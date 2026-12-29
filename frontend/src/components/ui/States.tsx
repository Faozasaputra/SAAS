import { AlertCircle, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './Button';
import { cn } from '@/utils/cn';

function LayeredStateIllustration({ isError = false }: { isError?: boolean }) {
  return (
    <svg
      viewBox="0 0 92 72"
      aria-hidden="true"
      className="h-16 w-20 shrink-0"
    >
      <path
        d="M46 34 88 52 46 70 4 52z"
        className="fill-slate-200/80 stroke-slate-300 dark:fill-slate-800 dark:stroke-slate-700"
        strokeWidth="1.2"
      />
      <path
        d="M46 18 88 36 46 54 4 36z"
        className={cn(
          'stroke-width-[1.2]',
          isError
            ? 'fill-red-100 stroke-red-300 dark:fill-red-950/60 dark:stroke-red-800'
            : 'fill-emerald-100/90 stroke-emerald-300 dark:fill-emerald-950/60 dark:stroke-emerald-800',
        )}
      />
      <path
        d="M46 2 88 20 46 38 4 20z"
        className="fill-white stroke-slate-300 dark:fill-slate-900 dark:stroke-slate-700"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export interface EmptyStateProps {
  title: string;
  description?: string | null;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, action, icon, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-2 px-6 py-11 text-center',
        className,
      )}
    >
      {icon ?? <LayeredStateIllustration />}
      <h3 className="mt-1 font-display text-base font-semibold text-ink">{title}</h3>
      {description && <p className="max-w-md text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  error?: unknown;
  message?: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({
  title = 'Data tidak bisa dimuat',
  error,
  message,
  onRetry,
  className,
}: ErrorStateProps) {
  const resolvedMessage =
    message ??
    (error instanceof Error ? error.message : 'Terjadi kendala saat mengambil data dari server.');

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center gap-2.5 px-6 py-11 text-center',
        className,
      )}
    >
      <div className="relative">
        <LayeredStateIllustration isError />
        <AlertCircle
          aria-hidden="true"
          className="absolute -right-1 -top-1 h-5 w-5 rounded-full bg-surface text-red-600 dark:text-red-400"
        />
      </div>
      <h3 className="mt-1 font-display text-base font-semibold text-ink">{title}</h3>
      <p className="max-w-md text-sm text-ink-muted">{resolvedMessage}</p>
      {onRetry && (
        <div className="mt-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={onRetry}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Coba lagi
          </Button>
        </div>
      )}
    </div>
  );
}
