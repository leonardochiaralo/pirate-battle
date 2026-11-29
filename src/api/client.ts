import axios, { AxiosError } from 'axios';
import type { z } from 'zod';
import { whenMocksSettled } from '@/mocks/startMocks';
import {
  historyPageSchema, PAGE_SIZE, rankingPageSchema, submitResponseSchema,
  type HistoryPage, type MatchRecord, type RankingPage, type SubmitResponse,
} from './contracts';

const TIMEOUT_MS = Number(import.meta.env.VITE_API_TIMEOUT_MS ?? 4000);

const http = axios.create({ baseURL: '/api', timeout: TIMEOUT_MS });

http.interceptors.request.use(async (config) => {
  await whenMocksSettled();
  return config;
});

export class InvalidResponseError extends Error {
  override readonly name = 'InvalidResponseError';
}

/** A response older than one already shown. Retrying fetches the current data. */
export class StaleResponseError extends Error {
  override readonly name = 'StaleResponseError';
}

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) throw new InvalidResponseError('The server sent an unexpected response.');
  return result.data;
}

const newestRevision = new Map<string, number>();

function rejectStale<T extends { revision: number }>(resource: string, page: T): T {
  const newest = newestRevision.get(resource) ?? 0;
  if (page.revision < newest) throw new StaleResponseError('Received an outdated response.');
  newestRevision.set(resource, page.revision);
  return page;
}

export interface RankingQuery {
  readonly configKey: string;
  readonly sessionSeconds: number;
  readonly spawnSeconds: number;
  readonly page: number;
}

export async function fetchRanking(query: RankingQuery, signal: AbortSignal): Promise<RankingPage> {
  const { data } = await http.get<unknown>('/rankings', {
    params: { ...query, pageSize: PAGE_SIZE },
    signal,
  });
  return rejectStale('ranking', parse(rankingPageSchema, data));
}

export async function fetchHistory(playerId: string, page: number, signal: AbortSignal): Promise<HistoryPage> {
  const { data } = await http.get<unknown>(`/players/${encodeURIComponent(playerId)}/matches`, {
    params: { page, pageSize: PAGE_SIZE },
    signal,
  });
  return rejectStale('history', parse(historyPageSchema, data));
}

/** Idempotent: repeating the request returns the record that already exists. */
export async function submitMatch(record: MatchRecord): Promise<SubmitResponse> {
  const { data } = await http.put<unknown>(`/matches/${encodeURIComponent(record.matchId)}`, record);
  return parse(submitResponseSchema, data);
}

export function isRetryable(error: unknown): boolean {
  if (error instanceof StaleResponseError) return true;
  if (!(error instanceof AxiosError)) return false;
  const status = error.response?.status;
  return status === undefined || status === 408 || status === 429 || status >= 500;
}

export function describeError(error: unknown): string {
  if (error instanceof AxiosError) {
    if (error.code === AxiosError.ECONNABORTED || error.code === AxiosError.ETIMEDOUT) {
      return 'The server took too long to respond.';
    }
    if (!error.response) return 'Could not reach the server.';
    return error.response.status >= 500
      ? 'The server is unavailable right now.'
      : `The server rejected the request (${error.response.status}).`;
  }
  return error instanceof InvalidResponseError ? error.message : 'Something went wrong.';
}
