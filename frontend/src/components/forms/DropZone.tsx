import { Upload } from 'lucide-react';
import { useId, useRef, useState, type DragEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';

export interface DropZoneProps {
  accept?: string;
  hint?: string;
  label?: string;
  buttonLabel?: string;
  selectedFileName?: string | null;
  disabled?: boolean;
  onFileSelect: (file: File) => void;
  className?: string;
}

export function DropZone({
  accept,
  hint,
  label = 'Tarik berkas ke sini atau pilih dari perangkat Anda.',
  buttonLabel = 'Pilih berkas',
  selectedFileName,
  disabled = false,
  onFileSelect,
  className,
}: DropZoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isOver, setIsOver] = useState(false);

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!disabled) setIsOver(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsOver(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsOver(false);
    if (disabled) return;
    const file = event.dataTransfer.files?.[0];
    if (file) onFileSelect(file);
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        'flex flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed px-6 py-7 text-center transition-colors',
        isOver
          ? 'border-brand bg-brand-soft/60'
          : 'border-line-strong bg-sunken/60 hover:border-slate-400 dark:hover:border-slate-500',
        disabled && 'opacity-55',
        className,
      )}
    >
      <p className="text-sm font-medium text-ink">{label}</p>
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        leftIcon={<Upload className="h-4 w-4" />}
        onClick={() => inputRef.current?.click()}
      >
        {buttonLabel}
      </Button>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        disabled={disabled}
        aria-label={buttonLabel}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFileSelect(file);
          event.target.value = '';
        }}
        className="sr-only"
      />
      {selectedFileName && (
        <p role="status" className="text-xs font-semibold text-brand-ink">
          Berkas dipilih: {selectedFileName}
        </p>
      )}
      {hint && <p className="max-w-lg text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}
