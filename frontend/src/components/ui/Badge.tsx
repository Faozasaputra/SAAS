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
  brand: 'bg-brand-soft text-brand-ink border-brand/25',
  success: 'bg-success-soft text-success-ink border-success/25',
  warning: 'bg-warning-soft text-warning-ink border-warning/30',
  danger: 'bg-danger-soft text-danger-ink border-danger/30',
  info: 'bg-info-soft text-info-ink border-info/25',
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-ink-subtle',
  brand: 'bg-brand',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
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
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-snug',
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    >
      {dot && (
        <span
          className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT_CLASSES[variant])}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}

/**
 * Kamus pemetaan status domain SAAS ke varian dan label Bahasa Indonesia yang konsisten.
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
  critical: ['danger', 'Kritis'],
  warning: ['warning', 'Peringatan'],
  information: ['info', 'Informasi'],
  recovery: ['success', 'Pulih'],
  active: ['danger', 'Aktif'],
  acknowledged: ['warning', 'Ditinjau'],
  resolved: ['success', 'Selesai'],
  pending: ['info', 'Menunggu'],
  sent: ['success', 'Terkirim'],
  failed: ['danger', 'Gagal'],
  retrying: ['warning', 'Mencoba ulang'],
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
