import { Loader2 } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/utils/cn';

export type ButtonVariant = 'primary' | 'brand' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  brand:
    'bg-brand text-white border-transparent shadow-xs hover:bg-brand-hover active:translate-y-px',
  primary:
    'bg-primary text-primary-ink border-transparent shadow-xs hover:bg-primary-hover active:translate-y-px',
  secondary:
    'bg-elevated text-ink border-line-strong shadow-xs hover:bg-sunken active:translate-y-px',
  outline:
    'bg-transparent text-ink border-line-strong hover:bg-sunken active:translate-y-px',
  ghost:
    'bg-transparent text-ink border-transparent hover:bg-sunken active:translate-y-px',
  danger:
    'bg-red-600 text-white border-transparent shadow-xs hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500 active:translate-y-px',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 py-1.5 text-xs gap-1.5 rounded-md',
  md: 'min-h-10 px-4 py-2 text-sm gap-2 rounded-lg',
  lg: 'min-h-12 px-5 py-2.5 text-base gap-2.5 rounded-lg',
  icon: 'h-10 w-10 p-0 rounded-lg justify-center',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant = 'secondary',
    size = 'md',
    isLoading = false,
    leftIcon,
    rightIcon,
    disabled,
    type = 'button',
    children,
    ...props
  },
  ref,
) {
  const isDisabled = disabled || isLoading;
  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={isLoading || undefined}
      className={cn(
        'inline-flex items-center justify-center border font-semibold transition-colors select-none',
        'disabled:cursor-not-allowed disabled:opacity-55',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>
      )}
      {children}
      {!isLoading && rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
    </button>
  );
});
