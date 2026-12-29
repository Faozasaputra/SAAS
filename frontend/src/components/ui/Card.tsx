import type { HTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/utils/cn';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  padded?: boolean;
  as?: 'section' | 'div' | 'article';
}

export function Card({
  padded = false,
  as: Component = 'section',
  className,
  children,
  ...props
}: CardProps) {
  return (
    <Component
      className={cn(
        'min-w-0 rounded-xl border border-line bg-surface shadow-card',
        padded && 'p-5 sm:p-6',
        className,
      )}
      {...props}
    >
      {children}
    </Component>
  );
}

export function CardHeader({
  title,
  description,
  action,
  bordered = false,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  bordered?: boolean;
  className?: string;
}) {
  return (
    <header
      className={cn(
        'flex flex-wrap items-center justify-between gap-3',
        bordered ? 'border-b border-line px-5 py-4' : 'mb-4',
        className,
      )}
    >
      <div className="min-w-0">
        <h2 className="font-display text-base font-semibold tracking-tight text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-ink-muted">{description}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </header>
  );
}

export interface StatCardProps {
  label: string;
  value: ReactNode;
  href?: string;
  icon?: ReactNode;
  hint?: ReactNode;
  attention?: boolean;
  className?: string;
}

export function StatCard({
  label,
  value,
  href,
  icon,
  hint,
  attention = false,
  className,
}: StatCardProps) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-ink-muted">{label}</span>
        {icon && (
          <span
            className={cn(
              'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
              attention ? 'bg-warning-soft text-warning-ink' : 'bg-sunken text-ink-muted',
            )}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
      </div>
      <div className="mt-2">
        <strong
          className={cn(
            'block font-display text-2xl font-bold tracking-tight tabular-nums',
            attention ? 'text-amber-700 dark:text-amber-400' : 'text-ink',
          )}
        >
          {value}
        </strong>
        {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
      </div>
    </>
  );

  const baseClass = cn(
    'flex min-w-0 flex-col justify-between rounded-xl border bg-surface p-4 shadow-card transition-colors',
    attention ? 'border-amber-500/40' : 'border-line',
    href && 'hover:border-brand/50 hover:bg-sunken/60',
    className,
  );

  if (href) {
    return (
      <Link to={href} className={baseClass}>
        {content}
      </Link>
    );
  }

  return <div className={baseClass}>{content}</div>;
}

export function FactsList({
  items,
  className,
}: {
  items: ReadonlyArray<readonly [string, ReactNode]>;
  className?: string;
}) {
  return (
    <dl
      className={cn(
        'grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4',
        className,
      )}
    >
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs font-medium text-ink-muted">{label}</dt>
          <dd className="mt-0.5 break-words text-sm font-semibold text-ink">{value ?? '-'}</dd>
        </div>
      ))}
    </dl>
  );
}

export type NoticeVariant = 'info' | 'success' | 'warning' | 'danger';

const NOTICE_CLASSES: Record<NoticeVariant, string> = {
  info: 'bg-info-soft text-info-ink border-blue-500/25',
  success: 'bg-success-soft text-success-ink border-emerald-500/25',
  warning: 'bg-warning-soft text-warning-ink border-amber-500/30',
  danger: 'bg-danger-soft text-danger-ink border-red-500/30',
};

export function Notice({
  variant = 'info',
  role,
  className,
  children,
}: {
  variant?: NoticeVariant;
  role?: 'alert' | 'status';
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role={role}
      className={cn(
        'rounded-lg border px-3.5 py-2.5 text-sm leading-relaxed break-words',
        NOTICE_CLASSES[variant],
        className,
      )}
    >
      {children}
    </div>
  );
}
