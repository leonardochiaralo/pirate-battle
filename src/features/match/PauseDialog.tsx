import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { MuteButton } from '@/ui/MuteButton';

interface PauseDialogProps {
  blockedByOrientation: boolean;
  onResume: () => void;
  onRestart: () => void;
  onLeave: () => void;
}

export function PauseDialog({ blockedByOrientation, onResume, onRestart, onLeave }: PauseDialogProps) {
  const resume = () => {
    if (!blockedByOrientation) onResume();
  };
  return (
    <Dialog title="Paused" onClose={resume}>
      <p>{blockedByOrientation ? 'Rotate your device to landscape to continue.' : 'Ready when you are.'}</p>
      <div className="stack">
        <Button autoFocus onClick={resume} disabled={blockedByOrientation}>Resume</Button>
        <Button onClick={onRestart} disabled={blockedByOrientation}>Restart</Button>
        <Button onClick={onLeave}>Main Menu</Button>
      </div>
      <p className="hint">Leaving or restarting abandons this match without recording it.</p>
      <MuteButton />
    </Dialog>
  );
}
