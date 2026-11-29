import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type KeyboardEvent } from 'react';
import { usePendingCount } from '@/api/hooks';
import { outbox } from '@/api/outbox';
import { submitPending } from '@/api/matchSync';
import { HistoryTab, RankingTab } from './LogPanel';

const TABS = [
  { id: 'ranking', label: 'Ranking', Panel: RankingTab },
  { id: 'history', label: 'Match History', Panel: HistoryTab },
] as const;

type TabId = (typeof TABS)[number]['id'];

function PendingNotice() {
  const queryClient = useQueryClient();
  const count = usePendingCount();
  if (count === 0) return null;
  const retryAll = () => outbox.list().forEach(({ matchId }) => void submitPending(queryClient, matchId));
  return (
    <div className="log-warning" role="status" data-testid="pending-notice">
      <span>{count === 1 ? '1 match is waiting to be recorded.' : `${count} matches are waiting to be recorded.`}</span>
      <button type="button" className="link-button" onClick={retryAll}>Send now</button>
    </div>
  );
}

/** Only the visible panel is mounted, so showing a tab again refreshes its data. */
export function CaptainsLog() {
  const [active, setActive] = useState<TabId>('ranking');
  const tabsRef = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});

  const handleKey = (event: KeyboardEvent) => {
    const index = TABS.findIndex(({ id }) => id === active);
    const targets: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1 + TABS.length, Home: 0, End: TABS.length - 1 };
    const target = targets[event.key];
    const next = target === undefined ? undefined : TABS[target % TABS.length];
    if (!next) return;
    event.preventDefault();
    setActive(next.id);
    tabsRef.current[next.id]?.focus();
  };

  return (
    <section className="log" aria-label="Captain's log">
      <div role="tablist" aria-label="Captain's log" className="tabs" onKeyDown={handleKey}>
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            ref={(element) => { tabsRef.current[id] = element; }}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={active === id}
            aria-controls={`panel-${id}`}
            tabIndex={active === id ? 0 : -1}
            className={`button ${active === id ? 'button-primary' : 'button-secondary'} tab`}
            onClick={() => setActive(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <PendingNotice />
      {TABS.map(({ id, Panel }) => (
        <div key={id} role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} hidden={active !== id} tabIndex={0}>
          {active === id && <Panel />}
        </div>
      ))}
    </section>
  );
}
