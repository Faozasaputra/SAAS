import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';

export interface UnsavedSaveBarProps {
  statusText: ReactNode;
  submitLabel?: string;
  disabled?: boolean;
  isLoading?: boolean;
  onSave: () => void;
  extraActions?: ReactNode;
  className?: string;
}

export function UnsavedSaveBar({
  statusText,
  submitLabel = 'Simpan perubahan',
  disabled = false,
  isLoading = false,
  onSave,
  extraActions,
  className,
}: UnsavedSaveBarProps) {
  return (
    <div
      className={cn(
        'sticky bottom-3 z-10 mx-3 my-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-strong bg-elevated/95 px-4 py-2.5 shadow-card backdrop-blur-md',
        className,
      )}
    >
      <span role="status" className="text-xs font-medium text-ink-muted">
        {statusText}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {extraActions}
        <Button
          variant="brand"
          size="sm"
          disabled={disabled}
          isLoading={isLoading}
          onClick={onSave}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
