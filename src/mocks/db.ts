import { z } from 'zod';
import { matchRecordSchema, type MatchRecord } from '@/api/contracts';
import { listStoredKeys, readStored, removeStored, writeStored } from '@/storage/localStore';

const MATCH_PREFIX = 'server:match:';
const ATTEMPT_PREFIX = 'server:attempts:';
/** Survives resets, so revisions keep growing for every open tab. */
const EPOCH_KEY = 'server-epoch';
const EPOCH_SIZE = 1_000_000;

const readEpoch = (): number => readStored(EPOCH_KEY, z.number().int().nonnegative()) ?? 0;

/** Persistent mock server state, one key per record so tabs never overwrite each other. */
export const db = {
  all(): MatchRecord[] {
    return listStoredKeys(MATCH_PREFIX)
      .map((key) => readStored(key, matchRecordSchema))
      .filter((record) => record !== null);
  },

  find(matchId: string): MatchRecord | null {
    return readStored(MATCH_PREFIX + matchId, matchRecordSchema);
  },

  insert(record: MatchRecord): boolean {
    return writeStored(MATCH_PREFIX + record.matchId, record);
  },

  get revision(): number {
    return readEpoch() * EPOCH_SIZE + listStoredKeys(MATCH_PREFIX).length;
  },

  /** Counts submissions of a match, so scenarios can fail the first ones only. */
  countAttempt(matchId: string): number {
    const next = (readStored(ATTEMPT_PREFIX + matchId, z.number()) ?? 0) + 1;
    writeStored(ATTEMPT_PREFIX + matchId, next);
    return next;
  },

  reset(): void {
    writeStored(EPOCH_KEY, readEpoch() + 1);
    listStoredKeys('server:').forEach(removeStored);
  },
};
