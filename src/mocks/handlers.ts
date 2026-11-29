import { delay, http, HttpResponse } from 'msw';
import { z } from 'zod';
import {
  compareHistory, compareRanking, matchRecordSchema,
  type HistoryPage, type MatchConfig, type MatchRecord, type RankingPage, type SubmitResponse,
} from '@/api/contracts';
import { createConfigKey, createConfigSnapshot } from '@/game/config/gameplayConfig';
import { loadOptions, loadProfile } from '@/storage/preferences';
import { db } from './db';
import { playerFixtures, rivalFixtures } from './fixtures';
import { networkState } from './networkState';
import { getScenario, type ScenarioId } from './scenarios';

const BASE_LATENCY_MS = 60;
const SLOW_MS = 2500;
const LATE_MS = 1200;
const EARLY_MS = 80;
const OUTAGE_ATTEMPTS = 3;

const problem = (status: number, message: string) => HttpResponse.json({ message }, { status });

function latencyOf(scenario: ScenarioId): number {
  switch (scenario) {
    case 'slow':
      return SLOW_MS;
    case 'variable-latency':
      return networkState.nextLatency();
    case 'out-of-order':
      return networkState.isLateRead() ? LATE_MS : EARLY_MS;
    default:
      return BASE_LATENCY_MS;
  }
}

/** Failures shared by every endpoint. Returns null when the request may proceed. */
async function commonFailure(scenario: ScenarioId): Promise<Response | null> {
  switch (scenario) {
    case 'timeout':
      await delay('infinite');
      return null;
    case 'offline':
      return HttpResponse.error();
    case 'http-4xx':
      return problem(400, 'Simulated bad request');
    case 'http-5xx':
      return problem(503, 'Simulated outage');
    default:
      return null;
  }
}

const pageQuerySchema = z.object({
  page: z.coerce.number().int().positive(),
  pageSize: z.coerce.number().int().positive().max(50),
});

const rankingQuerySchema = pageQuerySchema.extend({
  configKey: z.string().min(1),
  sessionSeconds: z.coerce.number().positive(),
  spawnSeconds: z.coerce.number().positive(),
});

function paginate<T>(items: readonly T[], requested: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(requested, totalPages);
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page,
    pageSize,
    totalItems: items.length,
    totalPages,
    revision: db.revision,
  };
}

function currentConfig(): MatchConfig {
  const { sessionSeconds, spawnSeconds } = loadOptions();
  const configKey = createConfigKey(createConfigSnapshot({ sessionSeconds, spawnSeconds }));
  return { configKey, sessionSeconds, spawnSeconds };
}

function pastMatches(scenario: ScenarioId, config: MatchConfig): MatchRecord[] {
  if (scenario !== 'multi-page') return [];
  const { playerId, name } = loadProfile();
  return playerFixtures(config, playerId, name);
}

function rankingRecords(scenario: ScenarioId, config: MatchConfig): MatchRecord[] {
  if (scenario === 'empty') return [];
  const stored = db.all().filter((record) => record.config.configKey === config.configKey);
  return [...stored, ...pastMatches(scenario, config), ...rivalFixtures(config, scenario === 'multi-page')];
}

function historyRecords(scenario: ScenarioId, playerId: string): MatchRecord[] {
  if (scenario === 'empty') return [];
  return [...db.all(), ...pastMatches(scenario, currentConfig())].filter((record) => record.playerId === playerId);
}

const sameRecord = (a: MatchRecord, b: MatchRecord): boolean =>
  JSON.stringify(matchRecordSchema.parse(a)) === JSON.stringify(matchRecordSchema.parse(b));

export const handlers = [
  http.get('/api/rankings', async ({ request }) => {
    const scenario = getScenario();
    const failure = await commonFailure(scenario);
    if (failure) return failure;
    if (scenario === 'ranking-failure') return problem(500, 'Simulated ranking failure');
    const query = rankingQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!query.success) return problem(400, 'Invalid ranking query');
    const { page, pageSize, ...config } = query.data;
    const ranked = rankingRecords(scenario, config)
      .sort(compareRanking)
      .map((record, index) => ({ ...record, rank: index + 1 }));
    // The snapshot is taken before the delay, so a late response really is outdated.
    const body: RankingPage = paginate(ranked, page, pageSize);
    await delay(latencyOf(scenario));
    return HttpResponse.json(body);
  }),

  http.get('/api/players/:playerId/matches', async ({ request, params }) => {
    const scenario = getScenario();
    const failure = await commonFailure(scenario);
    if (failure) return failure;
    if (scenario === 'history-failure') return problem(500, 'Simulated history failure');
    const query = pageQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!query.success) return problem(400, 'Invalid history query');
    const records = historyRecords(scenario, String(params.playerId)).sort(compareHistory);
    const body: HistoryPage = paginate(records, query.data.page, query.data.pageSize);
    await delay(latencyOf(scenario));
    return HttpResponse.json(body);
  }),

  http.put('/api/matches/:matchId', async ({ request, params }) => {
    const scenario = getScenario();
    const failure = await commonFailure(scenario);
    if (failure) return failure;
    const payload = matchRecordSchema.safeParse(await request.json().catch(() => null));
    if (!payload.success || payload.data.matchId !== params.matchId) return problem(422, 'Invalid match');
    const record = payload.data;

    const attempt = db.countAttempt(record.matchId);
    if (scenario === 'outage-at-match-end' && attempt <= OUTAGE_ATTEMPTS) return problem(503, 'Simulated outage');

    const existing = db.find(record.matchId);
    if (existing && !sameRecord(existing, record)) return problem(409, 'Match already exists with other data');
    if (!existing && !db.insert(record)) return problem(507, 'Storage is full');
    if (scenario === 'timeout-after-commit' && attempt === 1) await delay('infinite');

    await delay(latencyOf(scenario === 'out-of-order' ? 'success' : scenario));
    const body: SubmitResponse = { match: existing ?? record, created: !existing };
    return HttpResponse.json(body, { status: existing ? 200 : 201 });
  }),
];
