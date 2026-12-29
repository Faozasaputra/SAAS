import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './errorHandler';

const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 409, 413, 422, 429]);

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 20_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        retry(failureCount, error) {
          if (error instanceof ApiError && NON_RETRYABLE_STATUSES.has(error.status)) {
            return false;
          }
          return failureCount < 1;
        },
        retryDelay: import.meta.env.MODE === 'test' ? 10 : undefined,
      },
      mutations: {
        retry: false,
      },
    },
  });
}
