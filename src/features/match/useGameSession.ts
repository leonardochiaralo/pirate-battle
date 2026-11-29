import { useCallback, useEffect, useRef, useState } from 'react';
import { loadGameTextures } from '@/game/render/assetLoader';
import { GameSession, type MatchOutcome } from '@/game/session/gameSession';
import { connectTestBridge, disconnectTestBridge, startsFrozen } from '@/testing/testBridge';
import type { Match } from './createMatch';
import { setLastReport } from './profiling';

type SessionState =
  | { readonly status: 'loading'; readonly progress: number }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly session: GameSession };

interface SessionCallbacks {
  onEnded: (outcome: MatchOutcome) => void;
  onFinished: () => void;
}

const LOADING: SessionState = { status: 'loading', progress: 0 };

/** Bridges one GameSession to React, surviving Strict Mode and unmounts during loading. */
export function useGameSession(match: Match, callbacks: SessionCallbacks) {
  const hostRef = useRef<HTMLDivElement>(null);
  const callbacksRef = useRef(callbacks);
  const [state, setState] = useState<SessionState>(LOADING);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    callbacksRef.current = callbacks;
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let session: GameSession | null = null;

    const open = async (): Promise<void> => {
      const textures = await loadGameTextures((progress) => {
        if (!cancelled) setState({ status: 'loading', progress });
      });
      if (cancelled) return;
      session = await GameSession.create(
        {
          host,
          textures,
          setup: match.setup,
          reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          startFrozen: startsFrozen(),
          onEnded: (outcome) => {
            if (session) setLastReport(session.getFrameReport());
            callbacksRef.current.onEnded(outcome);
          },
          onFinished: () => callbacksRef.current.onFinished(),
        },
        () => cancelled,
      );
      if (!session) return;
      session.start();
      connectTestBridge(session);
      setState({ status: 'ready', session });
    };

    open().catch((error: unknown) => {
      console.warn('The match could not start.', error);
      if (!cancelled) setState({ status: 'failed' });
    });

    return () => {
      cancelled = true;
      disconnectTestBridge();
      session?.dispose();
    };
  }, [match, attempt]);

  const retry = useCallback(() => {
    setState(LOADING);
    setAttempt((value) => value + 1);
  }, []);

  return { hostRef, state, retry };
}
