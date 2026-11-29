import { useSyncExternalStore } from 'react';
import type { HudStore } from '@/game/session/hudStore';
import { IconButton } from '@/ui/Button';
import { formatClock } from '@/ui/format';

interface HudProps {
  store: HudStore;
  onPause: () => void;
}

function fillColor(ratio: number): string {
  if (ratio > 0.6) return 'green';
  return ratio > 0.3 ? 'amber' : 'red';
}

/** Horizontal extent of the fill art inside its 256 px sprite, from ui_sheet.json. */
const FILL = { start: 27, width: 202, sprite: 256 } as const;

const hiddenPercent = (ratio: number): number =>
  ((FILL.sprite - FILL.start - FILL.width * ratio) / FILL.sprite) * 100;

/** Announces milestones only; the visible values are readable text without live updates. */
function announcement(phase: string, remainingSeconds: number, ratio: number): string {
  if (phase === 'paused') return 'Game paused';
  if (phase === 'ended') return 'Battle over';
  if (remainingSeconds <= 10) return 'Ten seconds left';
  if (ratio <= 0.3) return 'Ship health is low';
  return 'Battle in progress';
}

export function Hud({ store, onPause }: HudProps) {
  const { health, maxHealth, score, remainingSeconds, phase } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const ratio = health / maxHealth;
  return (
    <section className="hud" aria-label="Match status">
      <div className="hud-health">
        <img className="hud-heart" src="/assets/ui/icon_heart.webp" alt="" />
        <div className="hud-health-frame" role="meter" aria-label="Health" aria-valuemin={0} aria-valuemax={maxHealth} aria-valuenow={health}>
          <img
            className="hud-health-fill"
            src={`/assets/ui/health_fill_${fillColor(ratio)}.webp`}
            alt=""
            style={{ clipPath: `inset(0 ${hiddenPercent(ratio)}% 0 0)` }}
          />
          <span data-testid="hud-health">{Math.ceil(health)} / {maxHealth}</span>
        </div>
      </div>
      <div className="hud-counter">
        <img src="/assets/ui/icon_score.webp" alt="" />
        <span className="visually-hidden">Score: </span>
        <span data-testid="hud-score">{score}</span>
      </div>
      <div className={`hud-counter ${remainingSeconds <= 10 ? 'hud-counter-warning' : ''}`}>
        <img src="/assets/ui/icon_time.webp" alt="" />
        <span className="visually-hidden">Time left: </span>
        <span role="timer" aria-live="off" data-testid="hud-time">{formatClock(remainingSeconds)}</span>
      </div>
      <IconButton icon="pause" label="Pause" onClick={onPause} />
      <p className="visually-hidden" role="status">{announcement(phase, remainingSeconds, ratio)}</p>
    </section>
  );
}
