import { Check, Copy, ShieldAlert, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/utils/cn';
import { Button } from './Button';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<ModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-4xl',
};

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  size?: ModalSize;
  footer?: ReactNode;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  hideCloseButton?: boolean;
  children: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  size = 'md',
  footer,
  closeOnBackdrop = true,
  closeOnEscape = true,
  hideCloseButton = false,
  children,
}: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    const previousActive = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const firstInput = panelRef.current?.querySelector<HTMLElement>(
        'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button[data-autofocus="true"]',
      );
      const firstFocusable = panelRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      (firstInput ?? firstFocusable ?? panelRef.current)?.focus();
    }, 10);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!closeOnEscape) return;
        event.stopPropagation();
        onClose();
        return;
      }

      if (event.key === 'Tab' && panelRef.current) {
        const nodes = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);

        if (nodes.length === 0) {
          event.preventDefault();
          panelRef.current.focus();
          return;
        }

        const first = nodes[0]!;
        const last = nodes[nodes.length - 1]!;
        const active = document.activeElement as HTMLElement | null;

        if (event.shiftKey) {
          if (!active || active === first || !panelRef.current.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !panelRef.current.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      previousActive?.focus?.();
    };
  }, [open, onClose, closeOnEscape]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6 short-landscape:p-2">
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.15 }}
        onClick={closeOnBackdrop ? onClose : undefined}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[3px]"
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.17, ease: [0.16, 1, 0.3, 1] }}
        className={cn(
          'glass-elevated relative z-10 flex max-h-[calc(100dvh-1.5rem)] short-landscape:max-h-[calc(100dvh-1rem)] w-full flex-col rounded-2xl border text-ink outline-none',
          SIZE_CLASSES[size],
        )}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6 short-landscape:py-2.5">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-lg font-bold tracking-tight text-ink">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-0.5 text-xs text-ink-muted">
                {description}
              </p>
            )}
          </div>
          {!hideCloseButton && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted transition hover:bg-sunken hover:text-ink after:absolute after:-inset-1"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </header>

        <div className="overflow-y-auto px-5 py-4 sm:px-6 short-landscape:py-3">{children}</div>

        {footer && (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3.5 sm:px-6 short-landscape:py-2.5">
            {footer}
          </footer>
        )}
      </motion.div>
    </div>,
    document.body,
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'brand';
  isLoading?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  variant = 'danger',
  isLoading = false,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            {cancelLabel}
          </Button>
          <Button
            variant={variant}
            isLoading={isLoading}
            data-autofocus="true"
            onClick={() => void onConfirm()}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-sm leading-relaxed text-ink-muted">{message}</div>
    </Modal>
  );
}

export interface SecretDialogProps {
  open: boolean;
  onClose: () => void;
  username: string;
  temporaryPassword: string;
}

export function SecretDialog({ open, onClose, username, temporaryPassword }: SecretDialogProps) {
  const [copiedField, setCopiedField] = useState<'username' | 'password' | 'both' | null>(null);

  const copyValue = async (field: 'username' | 'password' | 'both', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 2200);
    } catch {
      // Pengguna tetap dapat menyalin teks secara manual (select-all).
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Kata sandi sementara"
      size="sm"
      closeOnBackdrop={false}
      closeOnEscape={false}
      hideCloseButton
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() =>
              void copyValue('both', `Username: ${username}\nKata sandi: ${temporaryPassword}`)
            }
            leftIcon={
              copiedField === 'both' ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )
            }
          >
            {copiedField === 'both' ? 'Semua tersalin' : 'Salin keduanya'}
          </Button>
          <Button variant="brand" data-autofocus="true" onClick={onClose}>
            Selesai
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-xs leading-relaxed text-warning-ink">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            <strong>Hanya tampil satu kali.</strong> Dialog ini dikunci dari klik luar agar kata sandi
            tidak hilang sebelum Anda menyalinnya.
          </p>
        </div>

        <div className="space-y-1">
          <span className="text-xs font-medium text-ink-muted">Nama pengguna</span>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-brand/50 bg-brand-soft/60 px-3.5 py-2.5">
            <code className="select-all font-mono text-base font-bold text-ink">{username}</code>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void copyValue('username', username)}
              leftIcon={
                copiedField === 'username' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )
              }
            >
              {copiedField === 'username' ? 'Tersalin' : 'Salin'}
            </Button>
          </div>
        </div>

        <div className="space-y-1">
          <span className="text-xs font-medium text-ink-muted">Kata sandi sementara</span>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-brand/50 bg-brand-soft/60 px-3.5 py-2.5">
            <code className="select-all font-mono text-base font-bold text-ink">
              {temporaryPassword}
            </code>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void copyValue('password', temporaryPassword)}
              leftIcon={
                copiedField === 'password' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )
              }
            >
              {copiedField === 'password' ? 'Tersalin' : 'Salin'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
