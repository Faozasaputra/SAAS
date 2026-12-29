import { api } from '@/services/apiClient';
import type { PageQueryParams, PaginatedEnvelope } from '@/types/api';
import type {
  ActivityLog,
  GradeScaleItem,
  LogCategory,
  SystemSettingItem,
} from '@/types/domain';

export interface ActivityLogListParams extends PageQueryParams {
  category?: LogCategory | '';
  date?: string;
}

export interface SettingsOverview {
  items: SystemSettingItem[];
  scales: GradeScaleItem[];
}

export const systemService = {
  listLogs(params?: ActivityLogListParams): Promise<PaginatedEnvelope<ActivityLog>> {
    return api.getPaginated<ActivityLog>('/logs', params);
  },

  getSettings(): Promise<SettingsOverview> {
    return api.get<SettingsOverview>('/settings');
  },

  saveSettings(
    items: Array<{ key: string; value: string }>,
  ): Promise<{ changed: string[] }> {
    return api.put<{ changed: string[] }>('/settings', { items });
  },

  saveGradeScales(
    items: Array<{ letter: string; min_score: number; is_passing: boolean }>,
  ): Promise<{ recalculated: number }> {
    return api.put<{ recalculated: number }>('/settings/grade-scales', { items });
  },
};
