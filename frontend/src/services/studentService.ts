import { api, downloadApiFile } from '@/services/apiClient';
import type { MessageResult, PageQueryParams, PaginatedEnvelope } from '@/types/api';
import type {
  Student,
  StudentDetail,
  StudentImportCheckResult,
  StudentStatus,
  TemporaryAccountCredentials,
} from '@/types/domain';

export interface StudentListParams extends PageQueryParams {
  status?: StudentStatus | '';
  program?: string;
  entry_year?: number | '';
}

export interface StudentUpsertPayload {
  nim: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  program: string;
  entry_year: number;
  status: StudentStatus;
}

export const studentService = {
  list(params?: StudentListParams): Promise<PaginatedEnvelope<Student>> {
    return api.getPaginated<Student>('/students', params);
  },

  listPrograms(): Promise<string[]> {
    return api.get<string[]>('/students/programs');
  },

  getDetail(studentId: number): Promise<StudentDetail> {
    return api.get<StudentDetail>(`/students/${studentId}`);
  },

  create(payload: StudentUpsertPayload): Promise<Student> {
    return api.post<Student>('/students', payload);
  },

  update(studentId: number, payload: StudentUpsertPayload): Promise<Student> {
    return api.put<Student>(`/students/${studentId}`, payload);
  },

  remove(studentId: number): Promise<MessageResult> {
    return api.delete<MessageResult>(`/students/${studentId}`);
  },

  createAccount(studentId: number): Promise<TemporaryAccountCredentials> {
    return api.post<TemporaryAccountCredentials>(`/students/${studentId}/account`, {});
  },

  exportExcel(): Promise<string> {
    return downloadApiFile('/students/export', undefined, 'data-mahasiswa.xlsx');
  },

  downloadImportTemplate(): Promise<string> {
    return downloadApiFile('/students/import/template', undefined, 'template-mahasiswa.xlsx');
  },

  validateImport(file: File): Promise<StudentImportCheckResult> {
    const form = new FormData();
    form.append('file', file);
    return api.post<StudentImportCheckResult>('/students/import', form);
  },

  commitImport(importId: number): Promise<{ saved: number }> {
    return api.post<{ saved: number }>(`/students/import/${importId}/commit`, {});
  },
};
