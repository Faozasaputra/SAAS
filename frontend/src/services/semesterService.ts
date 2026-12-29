import { api } from '@/services/apiClient';
import type { MessageResult, PageQueryParams, PaginatedEnvelope } from '@/types/api';
import type { Semester } from '@/types/domain';

export type SemesterListParams = PageQueryParams;

export interface SemesterUpsertPayload {
  code: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
}

export const semesterService = {
  list(params?: SemesterListParams): Promise<PaginatedEnvelope<Semester>> {
    return api.getPaginated<Semester>('/semesters', params);
  },

  async listAll(): Promise<Semester[]> {
    const rows: Semester[] = [];
    for (let page = 1, pages = 1; page <= pages; page += 1) {
      const res = await api.getPaginated<Semester>('/semesters', { page, per_page: 100 });
      rows.push(...res.data);
      pages = res.meta.pages;
    }
    return rows;
  },

  create(payload: SemesterUpsertPayload): Promise<Semester> {
    return api.post<Semester>('/semesters', payload);
  },

  update(semesterId: number, payload: SemesterUpsertPayload): Promise<Semester> {
    return api.put<Semester>(`/semesters/${semesterId}`, payload);
  },

  remove(semesterId: number): Promise<MessageResult> {
    return api.delete<MessageResult>(`/semesters/${semesterId}`);
  },
};
