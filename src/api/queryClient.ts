import { QueryClient } from '@tanstack/react-query';
import { isRetryable } from './client';

const MAX_RETRIES = 2;
const BASE_DELAY_MS = 400;

export const retryPolicy = (failures: number, error: unknown): boolean =>
  failures < MAX_RETRIES && isRetryable(error);
export const retryDelay = (failures: number): number => BASE_DELAY_MS * 2 ** failures;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: retryPolicy,
      retryDelay,
      staleTime: 15_000,
      gcTime: 5 * 60_000,
      refetchOnMount: 'always',
      networkMode: 'always',
    },
    mutations: { retry: retryPolicy, retryDelay, networkMode: 'always' },
  },
});

export const queryKeys = {
  ranking: ['ranking'] as const,
  rankingPage: (configKey: string, page: number) => ['ranking', configKey, page] as const,
  history: ['history'] as const,
  historyPage: (playerId: string, page: number) => ['history', playerId, page] as const,
};

/** Cancels in-flight reads first, so a late response cannot replace newer data. */
export async function refreshLogs(client: QueryClient): Promise<void> {
  const keys = [queryKeys.ranking, queryKeys.history];
  await Promise.all(keys.map((queryKey) => client.cancelQueries({ queryKey })));
  // Errors belong to each tab; a failed refresh must not fail the submission.
  await Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey }).catch(() => undefined)));
}
