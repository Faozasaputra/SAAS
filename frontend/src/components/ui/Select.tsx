import { forwardRef, useId, type SelectHTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

export interface SelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  options: readonly SelectOption[];
  placeholder?: string;
  containerClassName?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  {
    id,
    label,
    hint,
    error,
    options,
    placeholder,
    className,
    containerClassName,
    required,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const errorId = `${selectId}-error`;
  const hintId = `${selectId}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('grid min-w-0 content-start gap-1.5', containerClassName)}>
      {label && (
        <label htmlFor={selectId} className="text-sm font-semibold text-ink">
          {label}
          {required && <span className="ml-0.5 text-red-600 dark:text-red-400" aria-hidden="true">*</span>}
        </label>
      )}
      <select
        ref={ref}
        id={selectId}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={cn(
          'min-h-10 w-full rounded-lg border bg-elevated px-3 py-2 text-sm text-ink transition-colors',
          'disabled:cursor-not-allowed disabled:opacity-55',
          error
            ? 'border-red-500 bg-danger-soft/40 focus-visible:outline-red-500'
            : 'border-line-strong hover:border-slate-400 dark:hover:border-slate-500',
          className,
        )}
        {...props}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((opt) => (
          <option key={String(opt.value)} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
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
