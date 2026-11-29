import type { UseQueryResult } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import type { HistoryPage, RankingPage } from '@/api/contracts';
import { describeError } from '@/api/client';
import { useHistory, useRanking } from '@/api/hooks';
import { createConfigKey, createConfigSnapshot } from '@/game/config/gameplayConfig';
import { loadOptions, loadProfile } from '@/storage/preferences';
import { Button, IconButton } from '@/ui/Button';
import { END_REASON_LABEL, formatClock, formatDate } from '@/ui/format';

interface PageInfo {
  items: readonly unknown[];
  page: number;
  totalPages: number;
}

interface QueryViewProps<T extends PageInfo> {
  query: UseQueryResult<T>;
  emptyMessage: string;
  /** The requested page, which may be ahead of the data while it loads. */
  page: number;
  onPage: (page: number) => void;
  children: (data: T) => ReactNode;
}

/** Loading, empty, error, background refresh and pagination shared by both tabs. */
function QueryView<T extends PageInfo>({ query, emptyMessage, page, onPage, children }: QueryViewProps<T>) {
  const { data, error, isPending, isFetching, refetch } = query;
  if (isPending) return <p role="status" className="log-message">Loading...</p>;
  if (!data) {
    return (
      <div role="alert" className="log-message">
        <p>{describeError(error)}</p>
        <Button variant="secondary" onClick={() => void refetch()}>Try Again</Button>
      </div>
    );
  }
  const requested = Math.min(page, data.totalPages);
  return (
    <div aria-busy={isFetching}>
      {error && (
        <div role="alert" className="log-warning">
          <span>Showing saved data. {describeError(error)}</span>
          <button type="button" className="link-button" onClick={() => void refetch()}>Try again</button>
        </div>
      )}
      {data.items.length === 0 ? <p className="log-message">{emptyMessage}</p> : children(data)}
      <nav className="pagination" aria-label="Pages">
        <IconButton icon="turn_left" label="Previous page" disabled={requested <= 1} onClick={() => onPage(requested - 1)} />
        <span aria-live="polite">Page {data.page} of {data.totalPages}</span>
        <IconButton icon="turn_right" label="Next page" disabled={requested >= data.totalPages} onClick={() => onPage(requested + 1)} />
      </nav>
      <p className="log-refresh" aria-hidden="true">{isFetching ? 'Updating...' : ''}</p>
    </div>
  );
}

function RankingTable({ data, playerId }: { data: RankingPage; playerId: string }) {
  return (
    <table>
      <thead><tr><th scope="col">Rank</th><th scope="col">Captain</th><th scope="col">Points</th><th scope="col">Played</th></tr></thead>
      <tbody>
        {data.items.map((entry) => (
          <tr key={entry.matchId} className={entry.playerId === playerId ? 'own-row' : ''}>
            <td>{String(entry.rank).padStart(2, '0')}</td>
            <td>
              {entry.rank === 1 && <img className="rank-star" src="/assets/ui/icon_score.webp" alt="" />}
              {entry.playerName}
              {entry.playerId === playerId && <span className="you-badge">You</span>}
            </td>
            <td>{entry.score}</td>
            <td><time dateTime={entry.finishedAt}>{formatDate(entry.finishedAt)}</time></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function HistoryTable({ data }: { data: HistoryPage }) {
  return (
    <table>
      <thead><tr><th scope="col">Date</th><th scope="col">Points</th><th scope="col">Duration</th><th scope="col">Outcome</th></tr></thead>
      <tbody>
        {data.items.map((match) => (
          <tr key={match.matchId}>
            <td><time dateTime={match.finishedAt}>{formatDate(match.finishedAt)}</time></td>
            <td>{match.score}</td>
            <td>{formatClock(match.durationMs / 1000)}</td>
            <td>{END_REASON_LABEL[match.endReason]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function RankingTab() {
  const [page, setPage] = useState(1);
  const [options] = useState(loadOptions);
  const [profile] = useState(loadProfile);
  const configKey = createConfigKey(createConfigSnapshot(options));
  const query = useRanking({ configKey, ...options, page });
  return (
    <>
      <p className="log-caption">{options.sessionSeconds} second battles · {options.spawnSeconds} second spawn interval</p>
      <QueryView query={query} emptyMessage="No captain has been ranked yet." page={page} onPage={setPage}>
        {(data) => <RankingTable data={data} playerId={profile.playerId} />}
      </QueryView>
    </>
  );
}

export function HistoryTab() {
  const [page, setPage] = useState(1);
  const [profile] = useState(loadProfile);
  const query = useHistory(profile.playerId, page);
  return (
    <>
      <p className="log-caption">Battles of {profile.name}</p>
      <QueryView query={query} emptyMessage="You have not finished any battle yet." page={page} onPage={setPage}>
        {(data) => <HistoryTable data={data} />}
      </QueryView>
    </>
  );
}
