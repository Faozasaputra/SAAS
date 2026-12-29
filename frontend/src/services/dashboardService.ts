import { useQuery } from '@tanstack/react-query';
import { api } from '@/services/apiClient';
import { ApiError } from '@/services/errorHandler';
import { queryKeys } from '@/services/queryKeys';
import type { DashboardData } from '@/types/domain';

export const dashboardService = {
  async getOverview(): Promise<DashboardData> {
    return api.get<DashboardData>('/dashboard');
  },
};

export function useDashboardQuery() {
  return useQuery<DashboardData, ApiError>({
    queryKey: queryKeys.dashboard.overview(),
    queryFn: dashboardService.getOverview,
  });
}
