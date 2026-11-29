import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { fetchHistory, fetchRanking, type RankingQuery } from './client';
import { outbox, type SubmissionState } from './outbox';
import { queryKeys } from './queryClient';

export function useRanking(query: RankingQuery) {
  return useQuery({
    queryKey: queryKeys.rankingPage(query.configKey, query.page),
    queryFn: ({ signal }) => fetchRanking(query, signal),
    placeholderData: keepPreviousData,
  });
}

export function useHistory(playerId: string, page: number) {
  return useQuery({
    queryKey: queryKeys.historyPage(playerId, page),
    queryFn: ({ signal }) => fetchHistory(playerId, page, signal),
    placeholderData: keepPreviousData,
  });
}

export const usePendingCount = (): number =>
  useSyncExternalStore(outbox.subscribe, outbox.getPendingCount);

export const useSubmissionState = (matchId: string): SubmissionState =>
  useSyncExternalStore(outbox.subscribe, () => outbox.stateOf(matchId));
