import { z } from 'zod';

export const endReasonSchema = z.enum(['time_up', 'player_destroyed']);

export const matchConfigSchema = z.object({
  /** Options plus a hash of the whole balance; only equal keys are comparable. */
  configKey: z.string().min(1),
  sessionSeconds: z.number().positive(),
  spawnSeconds: z.number().positive(),
});

export const matchRecordSchema = z.object({
  matchId: z.string().min(1),
  playerId: z.string().min(1),
  playerName: z.string().min(1),
  finishedAt: z.iso.datetime(),
  score: z.number().int().nonnegative(),
  durationMs: z.number().int().nonnegative(),
  endReason: endReasonSchema,
  config: matchConfigSchema,
});

export const rankingEntrySchema = matchRecordSchema.extend({ rank: z.number().int().positive() });

const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    totalItems: z.number().int().nonnegative(),
    totalPages: z.number().int().positive(),
    /** Grows with every accepted write; lets clients discard outdated responses. */
    revision: z.number().int().nonnegative(),
  });

export const rankingPageSchema = pageOf(rankingEntrySchema);
export const historyPageSchema = pageOf(matchRecordSchema);
export const submitResponseSchema = z.object({ match: matchRecordSchema, created: z.boolean() });

export type MatchConfig = z.infer<typeof matchConfigSchema>;
export type MatchRecord = z.infer<typeof matchRecordSchema>;
export type RankingEntry = z.infer<typeof rankingEntrySchema>;
export type RankingPage = z.infer<typeof rankingPageSchema>;
export type HistoryPage = z.infer<typeof historyPageSchema>;
export type SubmitResponse = z.infer<typeof submitResponseSchema>;

export const PAGE_SIZE = 5;

/** Deterministic order: score, longer survival, earlier date, then match id. */
export function compareRanking(a: MatchRecord, b: MatchRecord): number {
  return (
    b.score - a.score ||
    b.durationMs - a.durationMs ||
    Date.parse(a.finishedAt) - Date.parse(b.finishedAt) ||
    (a.matchId < b.matchId ? -1 : Number(a.matchId > b.matchId))
  );
}

export function compareHistory(a: MatchRecord, b: MatchRecord): number {
  return (
    Date.parse(b.finishedAt) - Date.parse(a.finishedAt) ||
    (a.matchId < b.matchId ? -1 : Number(a.matchId > b.matchId))
  );
}
