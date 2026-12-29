import { api, downloadApiFile } from '@/services/apiClient';
import type { MessageResult, PageQueryParams, PaginatedEnvelope } from '@/types/api';
import type {
  Assignment,
  AssignmentKind,
  AssignmentStatus,
  AssignmentSubmissionMember,
  Submission,
} from '@/types/domain';

export interface AssignmentListParams extends PageQueryParams {
  class_id?: number;
  meeting_id?: number;
  status?: AssignmentStatus | '';
  todo?: boolean | 'true' | 'false' | '';
  active?: boolean;
}

export interface AssignmentUpsertPayload {
  meeting_id: number;
  title: string;
  description?: string | null;
  kind: AssignmentKind;
  component_id?: number | null;
  weight?: number | null;
  due_at: string;
  allow_late: boolean;
  status: AssignmentStatus;
}

export interface SaveAssignmentScoresPayload {
  items: Array<{
    enrollment_id: number;
    score: number | null;
    feedback: string | null;
  }>;
}

export const assignmentService = {
  list(params?: AssignmentListParams): Promise<PaginatedEnvelope<Assignment>> {
    return api.getPaginated<Assignment>('/assignments', params);
  },

  getDetail(assignmentId: number): Promise<Assignment> {
    return api.get<Assignment>(`/assignments/${assignmentId}`);
  },

  create(payload: AssignmentUpsertPayload): Promise<Assignment> {
    return api.post<Assignment>('/assignments', payload);
  },

  update(assignmentId: number, payload: AssignmentUpsertPayload): Promise<Assignment> {
    return api.put<Assignment>(`/assignments/${assignmentId}`, payload);
  },

  remove(assignmentId: number): Promise<MessageResult> {
    return api.delete<MessageResult>(`/assignments/${assignmentId}`);
  },

  submitStudentWork(
    assignmentId: number,
    payload: { answer: string; link: string; file?: File | null },
  ): Promise<Submission> {
    const form = new FormData();
    form.append('answer', payload.answer);
    form.append('link', payload.link);
    if (payload.file) {
      form.append('file', payload.file);
    }
    return api.post<Submission>(`/assignments/${assignmentId}/submission`, form);
  },

  listSubmissions(assignmentId: number): Promise<AssignmentSubmissionMember[]> {
    return api.get<AssignmentSubmissionMember[]>(`/assignments/${assignmentId}/submissions`);
  },

  saveScores(
    assignmentId: number,
    payload: SaveAssignmentScoresPayload,
  ): Promise<{ saved: number }> {
    return api.put<{ saved: number }>(`/assignments/${assignmentId}/scores`, payload);
  },

  downloadSubmissionFile(submissionId: number, fallbackFilename = 'lampiran-tugas'): Promise<string> {
    return downloadApiFile(`/submissions/${submissionId}/file`, undefined, fallbackFilename);
  },
};
