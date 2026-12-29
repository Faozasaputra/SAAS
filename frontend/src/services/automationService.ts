import { api } from '@/services/apiClient';
import type { PageQueryParams, PaginatedEnvelope } from '@/types/api';
import type {
  AutomationJob,
  AutomationRun,
  AutomationRunStatus,
  ImportedFile,
  WorkerStatus,
} from '@/types/domain';

export interface AutomationOverview {
  worker: WorkerStatus;
  jobs: AutomationJob[];
}

export interface UpdateAutomationJobPayload {
  is_enabled: boolean;
  run_time?: string | null;
  interval_minutes?: number | null;
  max_retries: number;
  retry_delay_seconds: number;
}

export interface AutomationRunsListParams extends PageQueryParams {
  job_id?: number | '';
  status?: AutomationRunStatus | '';
}

export interface AutomationFilesMeta {
  folder: string;
  waiting: string[];
}

export const automationService = {
  getOverview(): Promise<AutomationOverview> {
    return api.get<AutomationOverview>('/automation');
  },

  updateJob(jobId: number, payload: UpdateAutomationJobPayload): Promise<AutomationJob> {
    return api.put<AutomationJob>(`/automation/jobs/${jobId}`, payload);
  },

  runJobNow(jobId: number): Promise<AutomationRun> {
    return api.post<AutomationRun>(`/automation/jobs/${jobId}/run`, {});
  },

  listRuns(params?: AutomationRunsListParams): Promise<PaginatedEnvelope<AutomationRun>> {
    return api.getPaginated<AutomationRun>('/automation/runs', params);
  },

  listFiles(
    params?: PageQueryParams,
  ): Promise<PaginatedEnvelope<ImportedFile, AutomationFilesMeta>> {
    return api.getPaginated<ImportedFile, AutomationFilesMeta>('/automation/files', params);
  },

  uploadIncomingFile(file: File): Promise<{ filename: string; rows: number }> {
    const form = new FormData();
    form.append('file', file);
    return api.post<{ filename: string; rows: number }>('/automation/files', form);
  },
};
