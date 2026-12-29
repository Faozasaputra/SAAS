import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/utils/cn';

export type BadgeVariant = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-sunken text-ink-muted border-line',
  brand: 'bg-brand-soft text-brand-ink border-emerald-500/20',
  success: 'bg-success-soft text-success-ink border-emerald-500/20',
  warning: 'bg-warning-soft text-warning-ink border-amber-500/25',
  danger: 'bg-danger-soft text-danger-ink border-red-500/25',
  info: 'bg-info-soft text-info-ink border-blue-500/25',
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-400',
  brand: 'bg-emerald-600 dark:bg-emerald-400',
  success: 'bg-emerald-600 dark:bg-emerald-400',
  warning: 'bg-amber-600 dark:bg-amber-400',
  danger: 'bg-red-600 dark:bg-red-400',
  info: 'bg-blue-600 dark:bg-blue-400',
};

export function Badge({
  variant = 'neutral',
  dot = true,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-0.5 text-xs font-semibold',
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    >
      {dot && <span className={cn('h-1.5 w-1.5 shrink-0 rounded-sm', DOT_CLASSES[variant])} aria-hidden="true" />}
      {children}
    </span>
  );
}

/**
 * Kamus pemetaan status domain SAAS ke varian dan label Badge yang seragam,
 * mempertahankan seluruh istilah status dari sistem lama.
 */
const STATUS_MAP: Record<string, [BadgeVariant, string]> = {
  incomplete: ['neutral', 'Belum lengkap'],
  passed: ['success', 'Lulus'],
  notpassed: ['danger', 'Gagal'],
  draf: ['neutral', 'Draf'],
  ditutup: ['neutral', 'Ditutup'],
  hadir: ['success', 'Hadir'],
  izin: ['warning', 'Izin'],
  sakit: ['warning', 'Sakit'],
  alpa: ['danger', 'Alpa'],
  committed: ['success', 'Diproses'],
  validated: ['info', 'Tervalidasi'],
  rejected: ['danger', 'Ditolak'],
  aktif: ['success', 'Aktif'],
  nonaktif: ['neutral', 'Nonaktif'],
  cuti: ['warning', 'Cuti'],
  lulus: ['info', 'Lulus'],
  critical: ['danger', 'Critical'],
  warning: ['warning', 'Warning'],
  information: ['info', 'Information'],
  recovery: ['success', 'Recovery'],
  active: ['danger', 'Active'],
  acknowledged: ['warning', 'Acknowledged'],
  resolved: ['success', 'Resolved'],
  pending: ['info', 'Pending'],
  sent: ['success', 'Sent'],
  failed: ['danger', 'Failed'],
  retrying: ['warning', 'Retrying'],
  queued: ['info', 'Menunggu worker'],
  running: ['info', 'Berjalan'],
  success: ['success', 'Berhasil'],
  terjadwal: ['info', 'Terjadwal'],
  berlangsung: ['success', 'Sudah berlangsung'],
  batal: ['neutral', 'Batal'],
};

export function StatusBadge({
  status,
  label,
  className,
}: {
  status: string;
  label?: string;
  className?: string;
}) {
  const [variant, defaultText] = STATUS_MAP[status] ?? ['neutral', status];
  return (
    <Badge variant={variant} className={className}>
      {label ?? defaultText}
    </Badge>
  );
}

export function PassStatusBadge({ isPassed }: { isPassed: boolean | null | undefined }) {
  if (isPassed === null || isPassed === undefined) {
    return <StatusBadge status="incomplete" />;
  }
  return <StatusBadge status={isPassed ? 'passed' : 'notpassed'} />;
}
