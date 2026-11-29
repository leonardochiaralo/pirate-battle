import type { MatchRecord } from '@/api/contracts';

export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export const formatDate = (iso: string): string => dateFormat.format(new Date(iso));

export const END_REASON_LABEL: Record<MatchRecord['endReason'], string> = {
  time_up: 'Time up',
  player_destroyed: 'Ship destroyed',
};
