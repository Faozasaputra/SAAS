import { RotateCcw } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';

export interface UnsavedSaveBarProps {
  statusText: ReactNode;
  submitLabel?: string;
  disabled?: boolean;
  isLoading?: boolean;
  onSave: () => void;
  onDiscard?: () => void;
  discardLabel?: string;
  extraActions?: ReactNode;
  className?: string;
}

export function UnsavedSaveBar({
  statusText,
  submitLabel = 'Simpan perubahan',
  disabled = false,
  isLoading = false,
  onSave,
  onDiscard,
  discardLabel = 'Reset draf',
  extraActions,
  className,
}: UnsavedSaveBarProps) {
  const hasUnsavedWork = !disabled && !isLoading;

  // Pencegahan kehilangan data ketika tab browser ditutup / dimuat ulang
  useEffect(() => {
    if (!hasUnsavedWork || typeof window === 'undefined') return undefined;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedWork]);

  return (
    <div
      className={cn(
        'sticky bottom-20 z-20 mx-3 my-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/35 bg-elevated/95 px-4 py-3 shadow-float backdrop-blur-md md:bottom-4',
        className,
      )}
    >
      <span role="status" className="text-xs font-semibold text-ink sm:text-sm">
        {statusText}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {extraActions}
        {onDiscard && !disabled && (
          <Button
            variant="ghost"
            size="sm"
            disabled={isLoading}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={onDiscard}
          >
            {discardLabel}
          </Button>
        )}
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
