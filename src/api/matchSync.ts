import type { QueryClient } from '@tanstack/react-query';
import { describeError, isRetryable, submitMatch } from './client';
import { outbox } from './outbox';
import { refreshLogs, retryDelay, retryPolicy } from './queryClient';
import type { MatchRecord, SubmitResponse } from './contracts';

const inFlight = new Map<string, Promise<void>>();

async function send(client: QueryClient, record: MatchRecord): Promise<void> {
  const { matchId } = record;
  outbox.setState(matchId, { status: 'sending' });
  const mutation = client.getMutationCache().build<SubmitResponse, Error, MatchRecord, unknown>(client, {
    mutationKey: ['submit-match', matchId],
    mutationFn: submitMatch,
    retry: retryPolicy,
    retryDelay,
    networkMode: 'always',
  });
  try {
    await mutation.execute(record);
    outbox.confirm(matchId);
    void refreshLogs(client);
  } catch (error) {
    const status = isRetryable(error) ? 'failed' : 'rejected';
    outbox.setState(matchId, { status, message: describeError(error) });
  }
}

/** Repeated calls and clicks for the same match share a single submission. */
export function submitPending(client: QueryClient, matchId: string): Promise<void> {
  const current = inFlight.get(matchId);
  if (current) return current;
  const record = outbox.get(matchId);
  if (!record) return Promise.resolve();
  const request = send(client, record).finally(() => inFlight.delete(matchId));
  inFlight.set(matchId, request);
  return request;
}

/** Resends everything pending. Rejected records wait for a manual retry. */
export function submitAllPending(client: QueryClient): void {
  for (const { matchId } of outbox.list()) {
    if (outbox.stateOf(matchId).status !== 'rejected') void submitPending(client, matchId);
  }
}
