import { api } from '@/services/apiClient';
import type { MessageResult, PageQueryParams, PaginatedEnvelope } from '@/types/api';
import type {
  Lecturer,
  LecturerDetail,
  LecturerStatus,
  TemporaryAccountCredentials,
} from '@/types/domain';

export interface LecturerListParams extends PageQueryParams {
  status?: LecturerStatus | '';
}

export interface LecturerUpsertPayload {
  nidn: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  program: string;
  status: LecturerStatus;
}

export const lecturerService = {
  list(params?: LecturerListParams): Promise<PaginatedEnvelope<Lecturer>> {
    return api.getPaginated<Lecturer>('/lecturers', params);
  },

  getDetail(lecturerId: number): Promise<LecturerDetail> {
    return api.get<LecturerDetail>(`/lecturers/${lecturerId}`);
  },

  create(payload: LecturerUpsertPayload): Promise<Lecturer> {
    return api.post<Lecturer>('/lecturers', payload);
  },

  update(lecturerId: number, payload: LecturerUpsertPayload): Promise<Lecturer> {
    return api.put<Lecturer>(`/lecturers/${lecturerId}`, payload);
  },

  remove(lecturerId: number): Promise<MessageResult> {
    return api.delete<MessageResult>(`/lecturers/${lecturerId}`);
  },

  createAccount(lecturerId: number): Promise<TemporaryAccountCredentials> {
    return api.post<TemporaryAccountCredentials>(`/lecturers/${lecturerId}/account`, {});
  },
};
