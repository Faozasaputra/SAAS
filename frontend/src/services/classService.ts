import { api } from '@/services/apiClient';
import type { MessageResult, PageQueryParams, PaginatedEnvelope } from '@/types/api';
import type { AcademicClass, EnrollmentMember, Student } from '@/types/domain';

export interface ClassListParams extends PageQueryParams {
  semester_id?: number | '';
  active?: boolean;
}

export interface ClassUpsertPayload {
  course_id: number;
  semester_id: number;
  lecturer_id: number;
  code: string;
  room?: string | null;
  schedule?: string | null;
  capacity: number;
}

export interface EnrollmentListParams extends PageQueryParams {
  class_id?: number;
}

export interface EnrollmentCandidateParams extends PageQueryParams {
  class_id: number;
}

export const classService = {
  list(params?: ClassListParams): Promise<PaginatedEnvelope<AcademicClass>> {
    return api.getPaginated<AcademicClass>('/classes', params);
  },

  async listActiveAll(): Promise<AcademicClass[]> {
    const rows: AcademicClass[] = [];
    for (let page = 1, pages = 1; page <= pages; page += 1) {
      const res = await api.getPaginated<AcademicClass>('/classes', {
        active: true,
        page,
        per_page: 100,
      });
      rows.push(...res.data);
      pages = res.meta.pages;
    }
    return rows;
  },

  getDetail(classId: number): Promise<AcademicClass> {
    return api.get<AcademicClass>(`/classes/${classId}`);
  },

  create(payload: ClassUpsertPayload): Promise<AcademicClass> {
    return api.post<AcademicClass>('/classes', payload);
  },

  update(classId: number, payload: ClassUpsertPayload): Promise<AcademicClass> {
    return api.put<AcademicClass>(`/classes/${classId}`, payload);
  },

  remove(classId: number): Promise<MessageResult> {
    return api.delete<MessageResult>(`/classes/${classId}`);
  },

  listEnrollments(params?: EnrollmentListParams): Promise<PaginatedEnvelope<EnrollmentMember>> {
    return api.getPaginated<EnrollmentMember>('/enrollments', params);
  },

  listCandidates(params: EnrollmentCandidateParams): Promise<PaginatedEnvelope<Student>> {
    return api.getPaginated<Student>('/enrollments/candidates', params);
  },

  enrollStudents(classId: number, studentIds: number[]): Promise<{ enrolled: number }> {
    return api.post<{ enrolled: number }>('/enrollments', {
      class_id: classId,
      items: studentIds.map((id) => ({ student_id: id })),
    });
  },

  removeEnrollment(enrollmentId: number): Promise<MessageResult> {
    return api.delete<MessageResult>(`/enrollments/${enrollmentId}`);
  },
};
