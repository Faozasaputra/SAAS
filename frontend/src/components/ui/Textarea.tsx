import { forwardRef, useId, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { id, label, hint, error, className, containerClassName, required, rows = 4, ...props },
  ref,
) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const errorId = `${textareaId}-error`;
  const hintId = `${textareaId}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('grid min-w-0 content-start gap-1.5', containerClassName)}>
      {label && (
        <label htmlFor={textareaId} className="text-sm font-semibold text-ink">
          {label}
          {required && <span className="ml-0.5 text-red-600 dark:text-red-400" aria-hidden="true">*</span>}
        </label>
      )}
      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={cn(
          'min-h-[108px] w-full resize-y rounded-lg border bg-elevated px-3 py-2 text-sm leading-relaxed text-ink transition-colors',
          'placeholder:text-ink-subtle disabled:cursor-not-allowed disabled:opacity-55',
          error
            ? 'border-red-500 bg-danger-soft/40 focus-visible:outline-red-500'
            : 'border-line-strong hover:border-slate-400 dark:hover:border-slate-500',
          className,
        )}
        {...props}
      />
      {hint && !error && (
        <span id={hintId} className="text-xs text-ink-muted">
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} role="alert" className="text-xs font-semibold text-danger-ink">
          {error}
        </span>
      )}
    </div>
  );
});
