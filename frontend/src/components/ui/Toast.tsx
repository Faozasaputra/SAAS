import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { useToastStore, type ToastVariant } from '@/stores/toastStore';
import { cn } from '@/utils/cn';

const VARIANT_STYLES: Record<
  ToastVariant,
  { border: string; badgeBg: string; icon: typeof Info; iconColor: string }
> = {
  default: {
    border: 'border-l-info',
    badgeBg: 'bg-info-soft',
    icon: Info,
    iconColor: 'text-info-ink',
  },
  success: {
    border: 'border-l-success',
    badgeBg: 'bg-success-soft',
    icon: CheckCircle2,
    iconColor: 'text-success-ink',
  },
  warning: {
    border: 'border-l-warning',
    badgeBg: 'bg-warning-soft',
    icon: AlertTriangle,
    iconColor: 'text-warning-ink',
  },
  danger: {
    border: 'border-l-danger',
    badgeBg: 'bg-danger-soft',
    icon: XCircle,
    iconColor: 'text-danger-ink',
  },
};

export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);

  return (
    <div
      aria-live="polite"
      aria-label="Pemberitahuan sistem"
      className="pointer-events-none fixed right-4 top-16 z-[95] flex w-[min(390px,calc(100vw-2rem))] flex-col gap-2.5 sm:right-6 short-landscape:top-3"
    >
      {toasts.map((toast) => {
        const style = VARIANT_STYLES[toast.variant];
        const Icon = style.icon;
        const isAssertive = toast.variant === 'danger';

        return (
          <motion.div
            key={toast.id}
            role={isAssertive ? 'alert' : 'status'}
            initial={{ opacity: 0, y: -10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-2xl border border-line-strong border-l-4 bg-elevated/95 px-4 py-3 text-sm text-ink shadow-float backdrop-blur-md',
              style.border,
            )}
          >
            <span
              className={cn(
                'mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg',
                style.badgeBg,
              )}
              aria-hidden="true"
            >
              <Icon className={cn('h-3.5 w-3.5', style.iconColor)} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-snug text-ink">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 break-words text-xs leading-relaxed text-ink-muted">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Tutup pemberitahuan"
              className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted transition hover:bg-sunken hover:text-ink after:absolute after:-inset-1"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        );
      })}
    </div>
  );
}
