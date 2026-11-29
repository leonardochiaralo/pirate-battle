import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { submitPending } from '@/api/matchSync';
import { outbox } from '@/api/outbox';
import type { GameSession } from '@/game/session/gameSession';
import { saveLastResult } from '@/storage/preferences';
import { Button } from '@/ui/Button';
import { useMediaQuery } from '@/ui/useMediaQuery';
import { createMatch } from './createMatch';
import { Hud } from './Hud';
import { isValidIntent } from './matchIntent';
import { PauseDialog } from './PauseDialog';
import { TouchControls } from './TouchControls';
import { useGameSession } from './useGameSession';

const PORTRAIT_TOUCH = '(pointer: coarse) and (orientation: portrait)';

export function MatchPage() {
  const { state } = useLocation();
  const [round, setRound] = useState(0);
  // Decided once per visit: later navigations must not unmount a running match.
  const [allowed] = useState(() => isValidIntent(state));
  if (!allowed) return <Navigate to="/" replace />;
  return <MatchView key={round} onRestart={() => setRound((value) => value + 1)} />;
}

function MatchView({ onRestart }: { onRestart: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [match] = useState(createMatch);
  const isTouch = useMediaQuery('(any-pointer: coarse)');
  const portrait = useMediaQuery(PORTRAIT_TOUCH);

  const { hostRef, state, retry } = useGameSession(match, {
    onEnded: (outcome) => {
      const record = match.toRecord(outcome);
      // Persisted before the first request, so a refresh cannot lose the match.
      saveLastResult(record);
      outbox.add(record);
      void submitPending(queryClient, record.matchId);
    },
    onFinished: () => void navigate('/result', { replace: true }),
  });

  const leave = () => void navigate('/', { replace: true });
  const session = state.status === 'ready' ? state.session : null;

  return (
    <main className="match" aria-label="Battle">
      <h1 className="visually-hidden">Battle</h1>
      {session ? <Hud store={session.hud} onPause={() => session.pause()} /> : <div className="hud" />}
      <div className="arena-host" ref={hostRef} data-testid="arena" />
      {session && isTouch && <TouchControls input={session.input} />}
      {session && <PauseGate session={session} portrait={portrait} onRestart={onRestart} onLeave={leave} />}
      {state.status === 'loading' && (
        <div className="match-overlay panel">
          <h2>Preparing the fleet</h2>
          <progress max={1} value={state.progress} aria-label="Loading assets" />
          <p role="status">Loading assets: {Math.round(state.progress * 100)}%</p>
          <Button variant="secondary" onClick={leave}>Main Menu</Button>
        </div>
      )}
      {state.status === 'failed' && (
        <div className="match-overlay panel" role="alert">
          <h2>Could not load the battle</h2>
          <p>Some game assets failed to load. Check your connection and try again.</p>
          <div className="stack">
            <Button autoFocus onClick={retry}>Retry</Button>
            <Button variant="secondary" onClick={leave}>Main Menu</Button>
          </div>
        </div>
      )}
    </main>
  );
}

interface PauseGateProps {
  session: GameSession;
  portrait: boolean;
  onRestart: () => void;
  onLeave: () => void;
}

function PauseGate({ session, portrait, onRestart, onLeave }: PauseGateProps) {
  const { phase } = useSyncExternalStore(session.hud.subscribe, session.hud.getSnapshot);

  useEffect(() => {
    if (portrait) session.pause();
  }, [portrait, session]);

  if (phase !== 'paused') return null;
  return (
    <PauseDialog
      blockedByOrientation={portrait}
      onResume={() => session.resume()}
      onRestart={onRestart}
      onLeave={onLeave}
    />
  );
}
