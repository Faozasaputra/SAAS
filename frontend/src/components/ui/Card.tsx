import { ArrowUpRight } from 'lucide-react';
import type { HTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/utils/cn';

export type CardAccent =
  | 'none'
  | 'brand'
  | 'emerald'
  | 'sapphire'
  | 'gold'
  | 'teal'
  | 'amber'
  | 'rose'
  | 'slate';

const CARD_ACCENT_BAR: Record<CardAccent, string> = {
  none: '',
  brand: 'from-brand/80 via-brand/35 to-transparent',
  emerald: 'from-emerald-500/80 via-teal-400/35 to-transparent',
  sapphire: 'from-sky-500/80 via-blue-400/35 to-transparent',
  gold: 'from-yellow-500/80 via-amber-400/35 to-transparent',
  teal: 'from-teal-500/80 via-cyan-400/35 to-transparent',
  amber: 'from-amber-500/85 via-yellow-400/35 to-transparent',
  rose: 'from-rose-500/80 via-red-400/35 to-transparent',
  slate: 'from-slate-500/75 via-slate-400/35 to-transparent',
};

export interface CardProps extends HTMLAttributes<HTMLElement> {
  padded?: boolean;
  accent?: CardAccent;
  as?: 'section' | 'div' | 'article';
}

export function Card({
  padded = false,
  accent = 'none',
  as: Component = 'section',
  className,
  children,
  ...props
}: CardProps) {
  return (
    <Component
      className={cn(
        'relative min-w-0 overflow-hidden rounded-xl border border-line bg-surface shadow-card transition-shadow',
        padded && 'p-5 sm:p-6',
        className,
      )}
      {...props}
    >
      {accent !== 'none' && (
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r',
            CARD_ACCENT_BAR[accent],
          )}
        />
      )}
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
        bordered ? 'border-b border-line px-5 py-4 sm:px-6' : 'mb-5',
        className,
      )}
    >
      <div className="min-w-0">
        <h2 className="font-display text-base font-semibold tracking-tight text-ink sm:text-[1.0625rem]">
          {title}
        </h2>
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-ink-muted sm:text-[13px]">
            {description}
          </p>
        )}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </header>
  );
}

export type StatCardTone =
  | 'neutral'
  | 'emerald'
  | 'sapphire'
  | 'gold'
  | 'teal'
  | 'amber'
  | 'rose'
  | 'slate';

interface StatToneStyle {
  surface: string;
  border: string;
  hoverBorder: string;
  topBar: string;
  icon: string;
  value: string;
  hint: string;
  arrow: string;
}

const STAT_TONE_STYLES: Record<StatCardTone, StatToneStyle> = {
  neutral: {
    surface: 'bg-surface',
    border: 'border-line',
    hoverBorder: 'hover:border-brand/50',
    topBar: 'from-brand/60 via-brand/20 to-transparent',
    icon: 'bg-sunken text-ink-muted ring-1 ring-line group-hover:bg-brand-soft group-hover:text-brand-ink',
    value: 'text-ink',
    hint: 'text-ink-muted',
    arrow: 'group-hover:text-brand',
  },
  emerald: {
    surface:
      'bg-gradient-to-br from-emerald-100/80 via-emerald-50/45 to-surface dark:from-emerald-500/[0.16] dark:via-emerald-950/30 dark:to-surface',
    border: 'border-emerald-300/75 dark:border-emerald-500/35',
    hoverBorder: 'hover:border-emerald-500 dark:hover:border-emerald-400/65',
    topBar: 'from-emerald-600 via-emerald-400/65 to-transparent',
    icon: 'bg-emerald-500/20 text-emerald-800 ring-1 ring-emerald-500/30 dark:bg-emerald-400/20 dark:text-emerald-200 dark:ring-emerald-400/35',
    value: 'text-emerald-950 dark:text-emerald-50',
    hint: 'text-emerald-700 dark:text-emerald-300',
    arrow: 'text-emerald-600/70 group-hover:text-emerald-700 dark:text-emerald-400/70 dark:group-hover:text-emerald-200',
  },
  sapphire: {
    surface:
      'bg-gradient-to-br from-sky-100/85 via-blue-50/45 to-surface dark:from-sky-500/[0.16] dark:via-sky-950/30 dark:to-surface',
    border: 'border-sky-300/75 dark:border-sky-500/35',
    hoverBorder: 'hover:border-sky-500 dark:hover:border-sky-400/65',
    topBar: 'from-sky-600 via-blue-400/65 to-transparent',
    icon: 'bg-sky-500/20 text-sky-800 ring-1 ring-sky-500/30 dark:bg-sky-400/20 dark:text-sky-200 dark:ring-sky-400/35',
    value: 'text-sky-950 dark:text-sky-50',
    hint: 'text-sky-700 dark:text-sky-300',
    arrow: 'text-sky-600/70 group-hover:text-sky-700 dark:text-sky-400/70 dark:group-hover:text-sky-200',
  },
  gold: {
    surface:
      'bg-gradient-to-br from-yellow-100/85 via-amber-50/40 to-surface dark:from-yellow-500/[0.15] dark:via-yellow-950/25 dark:to-surface',
    border: 'border-yellow-400/70 dark:border-yellow-500/35',
    hoverBorder: 'hover:border-yellow-500 dark:hover:border-yellow-400/65',
    topBar: 'from-yellow-600 via-amber-400/65 to-transparent',
    icon: 'bg-yellow-500/20 text-yellow-800 ring-1 ring-yellow-600/30 dark:bg-yellow-400/20 dark:text-yellow-200 dark:ring-yellow-400/35',
    value: 'text-yellow-950 dark:text-yellow-50',
    hint: 'text-yellow-800 dark:text-yellow-300',
    arrow: 'text-yellow-700/70 group-hover:text-yellow-800 dark:text-yellow-400/70 dark:group-hover:text-yellow-200',
  },
  slate: {
    surface:
      'bg-gradient-to-br from-slate-200/75 via-slate-100/45 to-surface dark:from-slate-400/[0.15] dark:via-slate-800/35 dark:to-surface',
    border: 'border-slate-300/85 dark:border-slate-500/40',
    hoverBorder: 'hover:border-slate-500 dark:hover:border-slate-300/65',
    topBar: 'from-slate-600 via-slate-400/60 to-transparent',
    icon: 'bg-slate-500/20 text-slate-800 ring-1 ring-slate-500/30 dark:bg-slate-400/20 dark:text-slate-100 dark:ring-slate-400/35',
    value: 'text-slate-900 dark:text-slate-50',
    hint: 'text-slate-700 dark:text-slate-300',
    arrow: 'text-slate-500 group-hover:text-slate-800 dark:text-slate-400 dark:group-hover:text-slate-100',
  },
  teal: {
    surface:
      'bg-gradient-to-br from-cyan-100/80 via-teal-50/45 to-surface dark:from-cyan-500/[0.15] dark:via-teal-950/30 dark:to-surface',
    border: 'border-cyan-300/75 dark:border-cyan-500/35',
    hoverBorder: 'hover:border-cyan-500 dark:hover:border-cyan-400/65',
    topBar: 'from-teal-600 via-cyan-400/65 to-transparent',
    icon: 'bg-cyan-500/20 text-teal-800 ring-1 ring-cyan-600/30 dark:bg-cyan-400/20 dark:text-cyan-200 dark:ring-cyan-400/35',
    value: 'text-teal-950 dark:text-cyan-50',
    hint: 'text-teal-700 dark:text-cyan-300',
    arrow: 'text-teal-600/70 group-hover:text-teal-700 dark:text-cyan-400/70 dark:group-hover:text-cyan-200',
  },
  amber: {
    surface:
      'bg-gradient-to-br from-orange-100/85 via-amber-50/45 to-surface dark:from-orange-500/[0.16] dark:via-orange-950/30 dark:to-surface',
    border: 'border-orange-300/80 dark:border-orange-500/40',
    hoverBorder: 'hover:border-orange-500 dark:hover:border-orange-400/65',
    topBar: 'from-orange-600 via-amber-400/65 to-transparent',
    icon: 'bg-orange-500/20 text-orange-800 ring-1 ring-orange-500/35 dark:bg-orange-400/20 dark:text-orange-200 dark:ring-orange-400/35',
    value: 'text-orange-950 dark:text-orange-100',
    hint: 'text-orange-800 dark:text-orange-300',
    arrow: 'text-orange-600/70 group-hover:text-orange-800 dark:text-orange-400/70 dark:group-hover:text-orange-200',
  },
  rose: {
    surface:
      'bg-gradient-to-br from-rose-100/85 via-rose-50/45 to-surface dark:from-rose-500/[0.16] dark:via-rose-950/30 dark:to-surface',
    border: 'border-rose-300/80 dark:border-rose-500/40',
    hoverBorder: 'hover:border-rose-500 dark:hover:border-rose-400/65',
    topBar: 'from-rose-600 via-red-400/65 to-transparent',
    icon: 'bg-rose-500/20 text-rose-800 ring-1 ring-rose-500/35 dark:bg-rose-400/20 dark:text-rose-200 dark:ring-rose-400/35',
    value: 'text-rose-950 dark:text-rose-100',
    hint: 'text-rose-700 dark:text-rose-300',
    arrow: 'text-rose-600/70 group-hover:text-rose-800 dark:text-rose-400/70 dark:group-hover:text-rose-200',
  },
};

export interface StatCardProps {
  label: string;
  value: ReactNode;
  href?: string;
  icon?: ReactNode;
  hint?: ReactNode;
  attention?: boolean;
  tone?: StatCardTone;
  className?: string;
}

export function StatCard({
  label,
  value,
  href,
  icon,
  hint,
  attention = false,
  tone,
  className,
}: StatCardProps) {
  const resolvedTone: StatCardTone = tone ?? (attention ? 'amber' : 'neutral');
  const style = STAT_TONE_STYLES[resolvedTone];

  const content = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r',
          style.topBar,
        )}
      />

      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium leading-snug text-ink-muted sm:text-[13px]">
          {label}
        </span>
        {icon && (
          <span
            className={cn(
              'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-transform duration-150 group-hover:scale-105',
              style.icon,
            )}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
      </div>

      <div className="mt-3.5 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <strong
            className={cn(
              'block font-display text-2xl font-bold leading-none tracking-tight tabular-nums sm:text-[1.75rem]',
              style.value,
            )}
          >
            {value}
          </strong>
          {hint && (
            <span className={cn('mt-1.5 block text-xs font-semibold', style.hint)}>{hint}</span>
          )}
        </div>
        {href && (
          <ArrowUpRight
            aria-hidden="true"
            className={cn(
              'h-4 w-4 shrink-0 text-ink-subtle transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5',
              style.arrow,
            )}
          />
        )}
      </div>
    </>
  );

  const baseClass = cn(
    'group relative flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border p-4 sm:p-5 shadow-card transition-all duration-150',
    style.surface,
    style.border,
    href && cn('hover:-translate-y-0.5 hover:shadow-card-hover', style.hoverBorder),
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
  info: 'bg-info-soft text-info-ink border-info/25',
  success: 'bg-success-soft text-success-ink border-success/25',
  warning: 'bg-warning-soft text-warning-ink border-warning/30',
  danger: 'bg-danger-soft text-danger-ink border-danger/30',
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
        'rounded-lg border px-4 py-3 text-sm leading-relaxed break-words',
        NOTICE_CLASSES[variant],
        className,
      )}
    >
      {children}
    </div>
  );
}
