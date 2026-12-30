import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  description?: string;
  error?: string;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { id, label, description, error, className, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className="grid gap-1">
      <div className="flex min-h-7 items-start gap-2.5 py-0.5">
        <input
          ref={ref}
          id={inputId}
          type="checkbox"
          aria-invalid={Boolean(error) || undefined}
          className={cn(
            'mt-0.5 h-[18px] w-[18px] shrink-0 cursor-pointer rounded border-line-strong accent-[rgb(var(--brand))] disabled:cursor-not-allowed disabled:opacity-55',
            className,
          )}
          {...props}
        />
        {label && (
          <label
            htmlFor={inputId}
            className="cursor-pointer select-none text-sm font-medium text-ink"
          >
            {label}
            {description && (
              <span className="mt-0.5 block text-xs font-normal text-ink-muted">
                {description}
              </span>
            )}
          </label>
        )}
      </div>
      {error && <span className="text-xs font-semibold text-danger-ink">{error}</span>}
    </div>
  );
});

export interface RadioGroupOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

export function RadioCardGroup<T extends string>({
  name,
  legend,
  value,
  options,
  onChange,
  className,
}: {
  name: string;
  legend: string;
  value: T;
  options: ReadonlyArray<RadioGroupOption<T>>;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <fieldset className={cn('space-y-2', className)}>
      <legend className="text-sm font-semibold text-ink">{legend}</legend>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {options.map((opt) => {
          const selected = opt.value === value;
          return (
            <label
              key={opt.value}
              className={cn(
                'relative flex cursor-pointer flex-col gap-0.5 rounded-xl border p-3.5 transition-all',
                selected
                  ? 'border-brand bg-brand-soft/75 ring-1 ring-inset ring-brand shadow-xs'
                  : 'border-line-strong bg-elevated hover:border-brand/40 hover:bg-sunken/70',
              )}
            >
              <input
                type="radio"
                name={name}
                value={opt.value}
                checked={selected}
                onChange={() => onChange(opt.value)}
                className="sr-only"
              />
              <span className="text-sm font-semibold text-ink">{opt.label}</span>
              {opt.description && <span className="text-xs text-ink-muted">{opt.description}</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export interface SwitchProps {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export function Switch({
  id,
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: SwitchProps) {
  const generatedId = useId();
  const switchId = id ?? generatedId;

  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <label htmlFor={switchId} className="cursor-pointer text-sm font-semibold text-ink">
          {label}
        </label>
        {description && <p className="mt-0.5 text-xs text-ink-muted">{description}</p>}
      </div>
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors after:absolute after:-inset-2',
          'disabled:cursor-not-allowed disabled:opacity-55',
          checked ? 'bg-brand' : 'bg-line-strong',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-5' : 'translate-x-0',
          )}
        />
      </button>
    </div>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  tone?: 'brand' | 'warning' | 'danger';
}

export function SegmentedControl<T extends string>({
  name,
  ariaLabel,
  value,
  options,
  onChange,
  className,
}: {
  name: string;
  ariaLabel: string;
  value: T | null;
  options: ReadonlyArray<SegmentOption<T>>;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex w-full overflow-hidden rounded-lg border border-line-strong bg-elevated sm:w-auto',
        className,
      )}
    >
      {options.map((opt, idx) => {
        const selected = value === opt.value;
        const activeTone =
          opt.tone === 'danger'
            ? 'bg-danger-soft text-danger-ink'
            : opt.tone === 'warning'
              ? 'bg-warning-soft text-warning-ink'
              : 'bg-brand text-brand-on';

        return (
          <label
            key={opt.value}
            className={cn(
              'relative flex-1 cursor-pointer select-none text-center sm:flex-none',
              idx > 0 && 'border-l border-line',
            )}
          >
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={selected}
              onChange={() => onChange(opt.value)}
              className="sr-only"
            />
            <span
              className={cn(
                'flex min-h-9 max-sm:min-h-10 items-center justify-center px-3 py-1.5 text-xs font-semibold transition-colors',
                selected ? activeTone : 'text-ink-muted hover:bg-sunken hover:text-ink',
              )}
            >
              {opt.label}
            </span>
          </label>
        );
      })}
    </div>
  );
}
