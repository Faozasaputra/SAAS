import { AlertCircle, BookOpen, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { Button } from './Button';

function AcademicStateMark({ isError = false }: { isError?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex h-12 w-12 items-center justify-center rounded-xl border',
        isError
          ? 'border-danger/30 bg-danger-soft text-danger-ink'
          : 'border-line bg-sunken text-ink-muted',
      )}
    >
      {isError ? <AlertCircle className="h-5 w-5" /> : <BookOpen className="h-5 w-5" />}
    </span>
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
        'flex flex-col items-center justify-center gap-2 px-6 py-12 text-center',
        className,
      )}
    >
      {icon ?? <AcademicStateMark />}
      <h3 className="mt-1.5 font-display text-base font-semibold text-ink">{title}</h3>
      {description && (
        <p className="max-w-md text-sm leading-relaxed text-ink-muted">{description}</p>
      )}
      {action && <div className="mt-3">{action}</div>}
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
        'flex flex-col items-center justify-center gap-2.5 px-6 py-12 text-center',
        className,
      )}
    >
      <AcademicStateMark isError />
      <h3 className="mt-1.5 font-display text-base font-semibold text-ink">{title}</h3>
      <p className="max-w-md text-sm leading-relaxed text-ink-muted">{resolvedMessage}</p>
      {onRetry && (
        <div className="mt-3">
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
