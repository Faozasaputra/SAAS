import { api } from '@/services/apiClient';
import type { PageQueryParams, PaginatedEnvelope } from '@/types/api';
import type { AlertItem, AlertPriority, AlertStatus } from '@/types/domain';

export interface AlertListParams extends PageQueryParams {
  status?: AlertStatus | '';
  priority?: AlertPriority | '';
  open?: boolean | 'true' | 'false' | '';
}

export const alertService = {
  list(params?: AlertListParams): Promise<PaginatedEnvelope<AlertItem>> {
    return api.getPaginated<AlertItem>('/alerts', params);
  },

  getDetail(alertId: number): Promise<AlertItem> {
    return api.get<AlertItem>(`/alerts/${alertId}`);
  },

  acknowledge(alertId: number): Promise<AlertItem> {
    return api.post<AlertItem>(`/alerts/${alertId}/acknowledge`, {});
  },

  resolve(alertId: number, note?: string | null): Promise<AlertItem> {
    return api.post<AlertItem>(`/alerts/${alertId}/resolve`, {
      note: note?.trim() || null,
    });
  },
};
