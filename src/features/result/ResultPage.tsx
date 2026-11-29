import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { useSubmissionState } from '@/api/hooks';
import { submitPending } from '@/api/matchSync';
import { clearMatchIntent, createMatchIntent } from '@/features/match/matchIntent';
import { getLastReport } from '@/features/match/profiling';
import { loadLastResult } from '@/storage/preferences';
import { Button } from '@/ui/Button';
import { END_REASON_LABEL, formatClock } from '@/ui/format';
import { Scene } from '@/ui/Scene';

function SubmissionStatus({ matchId }: { matchId: string }) {
  const queryClient = useQueryClient();
  const state = useSubmissionState(matchId);
  const canRetry = state.status === 'failed' || state.status === 'rejected';
  const text = {
    pending: 'Waiting to record the match.',
    sending: 'Recording the match...',
    confirmed: 'Match recorded in the ranking and history.',
    unknown: 'Record status unavailable.',
    failed: 'The match is saved on this device but not recorded yet.',
    rejected: 'The match could not be recorded.',
  }[state.status];
  return (
    <div className={`submission submission-${state.status}`}>
      <p role="status" data-testid="submission-status">
        {text} {'message' in state ? state.message : ''}
      </p>
      {/* Keeps its space when hidden, so a double click never lands on the next button. */}
      <Button
        variant="secondary"
        style={{ visibility: canRetry ? 'visible' : 'hidden' }}
        onClick={() => void submitPending(queryClient, matchId)}
      >
        Try Again
      </Button>
    </div>
  );
}

export function ResultPage() {
  const navigate = useNavigate();
  const [result] = useState(loadLastResult);
  const report = getLastReport();

  useEffect(clearMatchIntent, []);

  if (!result) return <Navigate to="/" replace />;
  return (
    <Scene>
      <h1>{result.endReason === 'time_up' ? 'Battle Complete' : 'Ship Destroyed'}</h1>
      <p className="result-score" data-testid="result-score">{result.score}</p>
      <dl className="result-details">
        <div><dt>Points</dt><dd>{result.score}</dd></div>
        <div><dt>Time played</dt><dd data-testid="result-time">{formatClock(result.durationMs / 1000)}</dd></div>
        <div><dt>Outcome</dt><dd data-testid="result-reason">{END_REASON_LABEL[result.endReason]}</dd></div>
      </dl>
      <SubmissionStatus matchId={result.matchId} />
      <div className="stack">
        <Button autoFocus onClick={() => void navigate('/play', { state: createMatchIntent() })}>Play Again</Button>
        <Button onClick={() => void navigate('/')}>Main Menu</Button>
      </div>
      {report && <pre className="profile-report" data-testid="profile-report">{JSON.stringify(report, null, 2)}</pre>}
    </Scene>
  );
}
