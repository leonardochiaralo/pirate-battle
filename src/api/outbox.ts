import { matchRecordSchema, type MatchRecord } from './contracts';
import { listStoredKeys, readStored, removeStored, STORAGE_PREFIX, writeStored } from '@/storage/localStore';

const PREFIX = 'outbox:';
const CONFIRMED_PREFIX = 'confirmed:';

export type SubmissionState =
  | { readonly status: 'pending' | 'sending' | 'confirmed' | 'unknown' }
  | { readonly status: 'failed' | 'rejected'; readonly message: string };

const UNKNOWN: SubmissionState = { status: 'unknown' };
const PENDING: SubmissionState = { status: 'pending' };
const CONFIRMED: SubmissionState = { status: 'confirmed' };

/**
 * Finished matches waiting for confirmation. One storage key per match keeps several tabs
 * from overwriting each other; memory covers environments without storage.
 */
class Outbox {
  private readonly records = new Map<string, MatchRecord>();
  private readonly states = new Map<string, SubmissionState>();
  private readonly listeners = new Set<() => void>();
  private pendingCount = 0;

  constructor() {
    this.load();
    window.addEventListener('storage', (event) => {
      if (event.key === null || event.key.startsWith(STORAGE_PREFIX + PREFIX)) {
        this.load();
        this.notify();
      }
    });
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getPendingCount = (): number => this.pendingCount;

  list(): MatchRecord[] {
    return [...this.records.values()];
  }

  get(matchId: string): MatchRecord | null {
    return this.records.get(matchId) ?? null;
  }

  stateOf(matchId: string): SubmissionState {
    const known = this.states.get(matchId);
    if (known) return known;
    if (this.records.has(matchId)) return PENDING;
    return listStoredKeys(CONFIRMED_PREFIX + matchId).length > 0 ? CONFIRMED : UNKNOWN;
  }

  add(record: MatchRecord): void {
    this.records.set(record.matchId, record);
    writeStored(PREFIX + record.matchId, record);
    this.setState(record.matchId, PENDING);
  }

  setState(matchId: string, state: SubmissionState): void {
    this.states.set(matchId, state);
    this.notify();
  }

  confirm(matchId: string): void {
    // Only the latest result needs this marker, so older ones are dropped.
    listStoredKeys(CONFIRMED_PREFIX).forEach(removeStored);
    writeStored(CONFIRMED_PREFIX + matchId, true);
    this.records.delete(matchId);
    removeStored(PREFIX + matchId);
    this.setState(matchId, CONFIRMED);
  }

  clear(): void {
    [...listStoredKeys(PREFIX), ...listStoredKeys(CONFIRMED_PREFIX)].forEach(removeStored);
    this.records.clear();
    this.states.clear();
    this.notify();
  }

  private load(): void {
    const keys = listStoredKeys(PREFIX);
    for (const key of keys) {
      const record = readStored(key, matchRecordSchema);
      if (record) this.records.set(record.matchId, record);
    }
    this.pendingCount = this.records.size;
  }

  private notify(): void {
    this.pendingCount = this.records.size;
    this.listeners.forEach((listener) => listener());
  }
}

export const outbox = new Outbox();
