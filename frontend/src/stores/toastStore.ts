import { create } from 'zustand';

export type ToastVariant = 'default' | 'success' | 'warning' | 'danger';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastState {
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'> & { durationMs?: number }) => string;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
}

let toastSeq = 0;

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  pushToast: ({ durationMs, ...toast }) => {
    const id = `toast-${++toastSeq}`;
    set((state) => ({ toasts: [...state.toasts, { id, ...toast }] }));
    const timeout = durationMs ?? (toast.variant === 'danger' ? 7500 : 4500);
    if (timeout > 0 && typeof window !== 'undefined') {
      window.setTimeout(() => {
        set((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) }));
      }, timeout);
    }
    return id;
  },
  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) })),
  clearToasts: () => set({ toasts: [] }),
}));
