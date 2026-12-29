import { api, downloadApiFile } from '@/services/apiClient';
import type { PaginatedEnvelope } from '@/types/api';
import type {
  ComponentKind,
  ExportFormat,
  GradeComponent,
  GradeHistoryItem,
  GradeRow,
  ImportedFile,
} from '@/types/domain';

export interface GradeListMeta {
  components: Record<string, GradeComponent[]>;
}

export interface GradeListParams {
  class_id?: number | '';
  active?: boolean;
}

export interface SaveClassGradesPayload {
  items: Array<{
    enrollment_id: number;
    scores: Array<{
      component_id: number;
      score: number | null;
    }>;
  }>;
}

export interface SaveCompositionPayload {
  items: Array<{
    id?: number | null;
    name: string;
    kind: ComponentKind;
    weight: number;
  }>;
}

export type ClassImportKind = 'nilai' | 'presensi';

export type CommittedClassImportResult = ImportedFile & {
  changed: number;
};

export const gradeService = {
  list(params?: GradeListParams): Promise<PaginatedEnvelope<GradeRow, GradeListMeta>> {
    return api.getPaginated<GradeRow, GradeListMeta>('/grades', params);
  },

  saveClassGrades(classId: number, payload: SaveClassGradesPayload): Promise<{ saved: number }> {
    return api.put<{ saved: number }>(`/grades/classes/${classId}`, payload);
  },

  getClassComponents(classId: number): Promise<GradeComponent[]> {
    return api.get<GradeComponent[]>(`/grades/classes/${classId}/components`);
  },

  saveClassComponents(
    classId: number,
    payload: SaveCompositionPayload,
  ): Promise<{ items: GradeComponent[]; recalculated: number }> {
    return api.put<{ items: GradeComponent[]; recalculated: number }>(
      `/grades/classes/${classId}/components`,
      payload,
    );
  },

  getEnrollmentHistory(enrollmentId: number): Promise<GradeHistoryItem[]> {
    return api.get<GradeHistoryItem[]>(`/grades/enrollments/${enrollmentId}/history`);
  },

  downloadImportTemplate(kind: ClassImportKind, classId: number): Promise<string> {
    return downloadApiFile(
      `/imports/template/${kind}/${classId}`,
      undefined,
      `template-${kind}-kelas-${classId}.xlsx`,
    );
  },

  validateClassImport(
    kind: ClassImportKind,
    classId: number,
    file: File,
  ): Promise<ImportedFile> {
    const form = new FormData();
    form.append('file', file);
    return api.post<ImportedFile>(`/imports/${kind}/${classId}`, form);
  },

  commitClassImport(importId: number): Promise<CommittedClassImportResult> {
    return api.post<CommittedClassImportResult>(`/imports/${importId}/commit`, {});
  },

  downloadImportReport(importId: number, format: ExportFormat): Promise<string> {
    return downloadApiFile(
      `/imports/${importId}/report`,
      { format },
      `laporan-berkas-${importId}.${format}`,
    );
  },

  exportClassGradesReport(classId: number, format: ExportFormat): Promise<string> {
    return downloadApiFile(
      '/reports/nilai',
      { format, class_id: classId },
      `laporan-nilai-kelas-${classId}.${format}`,
    );
  },
};
