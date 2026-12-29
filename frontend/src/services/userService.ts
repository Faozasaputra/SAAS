import { api } from '@/services/apiClient';
import type { MessageResult, PageQueryParams, PaginatedEnvelope } from '@/types/api';
import type { TemporaryAccountCredentials, User } from '@/types/domain';
import type { UserRole } from '@/types/rbac';

export interface UserListParams extends PageQueryParams {
  role?: UserRole | '';
}

export interface CreateAdminUserPayload {
  username: string;
  full_name: string;
  email?: string | null;
}

export interface UpdateUserPayload {
  full_name: string;
  email?: string | null;
  role: UserRole;
  is_enabled: boolean;
}

export type CreatedAdminResult = User & {
  temporary_password: string;
};

export const userService = {
  list(params?: UserListParams): Promise<PaginatedEnvelope<User>> {
    return api.getPaginated<User>('/users', params);
  },

  createAdmin(payload: CreateAdminUserPayload): Promise<CreatedAdminResult> {
    return api.post<CreatedAdminResult>('/users', payload);
  },

  update(userId: number, payload: UpdateUserPayload): Promise<User> {
    return api.put<User>(`/users/${userId}`, payload);
  },

  resetPassword(userId: number): Promise<TemporaryAccountCredentials> {
    return api.post<TemporaryAccountCredentials>(`/users/${userId}/reset-password`, {});
  },

  remove(userId: number): Promise<MessageResult> {
    return api.delete<MessageResult>(`/users/${userId}`);
  },
};
