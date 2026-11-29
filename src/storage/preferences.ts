import { z } from 'zod';
import { DEFAULT_OPTIONS, OPTION_LIMITS, type MatchOptions } from '@/game/config/gameplayConfig';
import { matchRecordSchema, type MatchRecord } from '@/api/contracts';
import { readStored, writeStored } from './localStore';

const { sessionSeconds, spawnSeconds } = OPTION_LIMITS;

const numberField = (label: string, { min, max }: { min: number; max: number }) =>
  z
    .number({ error: `${label} must be a number.` })
    .min(min, `${label} must be at least ${min} seconds.`)
    .max(max, `${label} must be at most ${max} seconds.`);

export const optionsSchema: z.ZodType<MatchOptions> = z.object({
  sessionSeconds: numberField('Game session time', sessionSeconds).int('Game session time must be a whole number.'),
  spawnSeconds: numberField('Enemy spawn time', spawnSeconds).multipleOf(0.5, 'Enemy spawn time must use steps of 0.5 seconds.'),
});

export const captainNameSchema = z
  .string()
  .trim()
  .min(2, 'Captain name must have at least 2 characters.')
  .max(20, 'Captain name must have at most 20 characters.');

const profileSchema = z.object({ playerId: z.string().min(1), name: captainNameSchema });
export type Profile = z.infer<typeof profileSchema>;

export const loadOptions = (): MatchOptions => readStored('options', optionsSchema) ?? DEFAULT_OPTIONS;
export const saveOptions = (options: MatchOptions): boolean => writeStored('options', options);

let sessionProfile: Profile | null = null;

export function loadProfile(): Profile {
  const stored = readStored('profile', profileSchema);
  if (stored) return stored;
  // Kept in memory too, so the identity is stable when storage is unavailable.
  sessionProfile ??= { playerId: crypto.randomUUID(), name: 'Captain Jack' };
  writeStored('profile', sessionProfile);
  return sessionProfile;
}

export function saveCaptainName(name: string): boolean {
  const next = { ...loadProfile(), name };
  sessionProfile = next;
  return writeStored('profile', next);
}

let sessionResult: MatchRecord | null = null;

export const loadLastResult = (): MatchRecord | null =>
  sessionResult ?? readStored('last-result', matchRecordSchema);

export function saveLastResult(record: MatchRecord): void {
  sessionResult = record;
  writeStored('last-result', record);
}
