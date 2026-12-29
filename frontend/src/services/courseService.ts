import { api } from '@/services/apiClient';
import type { MessageResult, PageQueryParams, PaginatedEnvelope } from '@/types/api';
import type { Course } from '@/types/domain';

export interface CourseListParams extends PageQueryParams {
  is_active?: boolean | 'true' | 'false' | '';
}

export interface CourseUpsertPayload {
  code: string;
  name: string;
  credits: number;
  is_active: boolean;
}

export const courseService = {
  list(params?: CourseListParams): Promise<PaginatedEnvelope<Course>> {
    return api.getPaginated<Course>('/courses', params);
  },

  async listAll(): Promise<Course[]> {
    const rows: Course[] = [];
    for (let page = 1, pages = 1; page <= pages; page += 1) {
      const res = await api.getPaginated<Course>('/courses', { page, per_page: 100 });
      rows.push(...res.data);
      pages = res.meta.pages;
    }
    return rows;
  },

  create(payload: CourseUpsertPayload): Promise<Course> {
    return api.post<Course>('/courses', payload);
  },

  update(courseId: number, payload: CourseUpsertPayload): Promise<Course> {
    return api.put<Course>(`/courses/${courseId}`, payload);
  },

  remove(courseId: number): Promise<MessageResult> {
    return api.delete<MessageResult>(`/courses/${courseId}`);
  },
};
