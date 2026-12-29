import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: ReactNode;
  rightAdornment?: ReactNode;
  enablePasswordToggle?: boolean;
  containerClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    id,
    label,
    hint,
    error,
    leftIcon,
    rightAdornment,
    enablePasswordToggle = false,
    type = 'text',
    className,
    containerClassName,
    required,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const [revealed, setRevealed] = useState(false);

  const isPasswordWithToggle = type === 'password' && enablePasswordToggle;
  const effectiveType = isPasswordWithToggle ? (revealed ? 'text' : 'password') : type;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('grid min-w-0 content-start gap-1.5', containerClassName)}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-semibold text-ink">
          {label}
          {required && <span className="ml-0.5 text-red-600 dark:text-red-400" aria-hidden="true">*</span>}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3 inline-flex text-ink-muted" aria-hidden="true">
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          type={effectiveType}
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={cn(
            'min-h-10 w-full rounded-lg border bg-elevated px-3 py-2 text-sm text-ink transition-colors',
            'placeholder:text-ink-subtle disabled:cursor-not-allowed disabled:opacity-55',
            error
              ? 'border-red-500 bg-danger-soft/40 focus-visible:outline-red-500'
              : 'border-line-strong hover:border-slate-400 dark:hover:border-slate-500',
            Boolean(leftIcon) && 'pl-9',
            (isPasswordWithToggle || Boolean(rightAdornment)) && 'pr-11',
            className,
          )}
          {...props}
        />
        {isPasswordWithToggle && (
          <button
            type="button"
            onClick={() => setRevealed((prev) => !prev)}
            aria-pressed={revealed}
            aria-label={revealed ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
            className="absolute right-1.5 inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted transition hover:bg-sunken hover:text-ink"
          >
            {revealed ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          </button>
        )}
        {!isPasswordWithToggle && rightAdornment && (
          <span className="absolute right-2.5 inline-flex items-center text-ink-muted">{rightAdornment}</span>
        )}
      </div>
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
