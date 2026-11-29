import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { submitAllPending } from '@/api/matchSync';
import { CaptainsLog } from '@/features/log/CaptainsLog';
import { clearMatchIntent, createMatchIntent } from '@/features/match/matchIntent';
import { NetworkScenarios } from '@/features/network-scenarios/NetworkScenarios';
import { Button } from '@/ui/Button';
import { MuteButton } from '@/ui/MuteButton';
import { Scene } from '@/ui/Scene';

const CONTROLS = [
  { action: 'Sail forward', keys: ['W', '↑'], icon: 'forward' },
  { action: 'Turn', keys: ['A', 'D', '←', '→'], icon: 'turn_left' },
  { action: 'Front cannon', keys: ['Space'], icon: 'fire_front' },
  { action: 'Left broadside', keys: ['Q'], icon: 'fire_left' },
  { action: 'Right broadside', keys: ['E'], icon: 'fire_right' },
  { action: 'Pause', keys: ['P', 'Esc'], icon: 'pause' },
] as const;

export function MenuPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    clearMatchIntent();
    submitAllPending(queryClient);
  }, [queryClient]);

  return (
    <Scene wide>
      <div className="menu">
        <section className="menu-main">
          <h1><img className="menu-title" src="/assets/ui/title_pirate_battle.webp" alt="Pirate Battle" /></h1>
          <p className="tagline">Set sail. Take command.</p>
          <div className="stack">
            <Button onClick={() => void navigate('/play', { state: createMatchIntent() })}>Play</Button>
            <Link to="/options" className="button button-primary">Options</Link>
          </div>
          <section aria-labelledby="controls-title" className="controls">
            <h2 id="controls-title">Controls</h2>
            <ul>
              {CONTROLS.map(({ action, keys, icon }) => (
                <li key={action}>
                  <img src={`/assets/ui/icon_${icon}.webp`} alt="" />
                  <span>{action}</span>
                  <span className="keys">{keys.map((key) => <kbd key={key}>{key}</kbd>)}</span>
                </li>
              ))}
            </ul>
            <p className="hint">On touch screens, use the on-screen buttons in landscape.</p>
          </section>
        </section>
        <CaptainsLog />
      </div>
      <footer className="menu-footer">
        <MuteButton />
        <NetworkScenarios />
      </footer>
    </Scene>
  );
}
