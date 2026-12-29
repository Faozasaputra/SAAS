import { create } from 'zustand';

interface CsrfState {
  token: string | null;
  setToken: (token: string | null) => void;
  clearToken: () => void;
}

/**
 * Token CSRF disimpan hanya di memori aplikasi (tidak pernah di localStorage).
 */
export const useCsrfStore = create<CsrfState>((set) => ({
  token: null,
  setToken: (token) => set({ token }),
  clearToken: () => set({ token: null }),
}));
