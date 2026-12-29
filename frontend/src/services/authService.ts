import { api, refreshCsrfToken } from '@/services/apiClient';
import { useCsrfStore } from '@/stores/csrfStore';
import type { MessageResult } from '@/types/api';
import type { CurrentUser, UserPreferences } from '@/types/domain';

export interface LoginPayload {
  username: string;
  password: string;
}

export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
}

export const authService = {
  async login(payload: LoginPayload): Promise<CurrentUser> {
    const user = await api.post<CurrentUser>('/auth/login', payload);
    // begin_session() di Flask memanggil session.clear(), jadi token CSRF sesi baru wajib disegarkan.
    useCsrfStore.getState().clearToken();
    await refreshCsrfToken();
    return user;
  },

  async logout(): Promise<MessageResult> {
    const result = await api.post<MessageResult>('/auth/logout', {});
    useCsrfStore.getState().clearToken();
    return result;
  },

  async getCurrentUser(): Promise<CurrentUser> {
    return api.get<CurrentUser>('/auth/me', undefined, {
      // Pemeriksaan sesi awal tidak perlu memicu redirect berulang bila memang belum login.
      _skipUnauthorizedHandler: true,
    } as Record<string, unknown>);
  },

  async changePassword(payload: ChangePasswordPayload): Promise<MessageResult> {
    const result = await api.put<MessageResult>('/auth/password', payload);
    useCsrfStore.getState().clearToken();
    await refreshCsrfToken();
    return result;
  },

  async updatePreferences(payload: Partial<UserPreferences>): Promise<UserPreferences> {
    return api.put<UserPreferences>('/preferences', payload);
  },

  async uploadProfilePhoto(file: Blob, filename = 'foto.jpg'): Promise<{ photo: string | null }> {
    const formData = new FormData();
    formData.append('file', file, filename);
    return api.put<{ photo: string | null }>('/profile/photo', formData);
  },

  async deleteProfilePhoto(): Promise<{ photo: null }> {
    return api.delete<{ photo: null }>('/profile/photo');
  },
};
