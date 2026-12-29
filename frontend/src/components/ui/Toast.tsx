import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useToastStore, type ToastVariant } from '@/stores/toastStore';
import { cn } from '@/utils/cn';

const VARIANT_STYLES: Record<ToastVariant, { border: string; icon: typeof Info; iconColor: string }> = {
  default: {
    border: 'border-l-emerald-400',
    icon: Info,
    iconColor: 'text-emerald-400',
  },
  success: {
    border: 'border-l-emerald-400',
    icon: CheckCircle2,
    iconColor: 'text-emerald-400',
  },
  warning: {
    border: 'border-l-amber-400',
    icon: AlertTriangle,
    iconColor: 'text-amber-400',
  },
  danger: {
    border: 'border-l-red-400',
    icon: XCircle,
    iconColor: 'text-red-400',
  },
};

export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-5 right-5 z-[95] flex w-[min(390px,calc(100vw-2.5rem))] flex-col gap-2.5"
    >
      {toasts.map((toast) => {
        const style = VARIANT_STYLES[toast.variant];
        const Icon = style.icon;
        return (
          <div
            key={toast.id}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-xl border border-slate-700/70 border-l-4 bg-slate-900 px-4 py-3 text-sm text-slate-50 shadow-float dark:bg-slate-800',
              style.border,
            )}
          >
            <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', style.iconColor)} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-snug">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 break-words text-xs text-slate-300">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Tutup pemberitahuan"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-800 hover:text-white dark:hover:bg-slate-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
