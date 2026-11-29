import type { QueryClient } from '@tanstack/react-query';
import { outbox } from '@/api/outbox';
import { refreshLogs } from '@/api/queryClient';
import { db } from './db';
import { networkState } from './networkState';
import { clearScenario } from './scenarios';

/** Restores the initial network state: scenario, server records and pending submissions. */
export async function resetMocks(client: QueryClient): Promise<void> {
  clearScenario();
  db.reset();
  outbox.clear();
  networkState.reset();
  await refreshLogs(client);
}
