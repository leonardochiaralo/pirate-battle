import { useSyncExternalStore } from 'react';
import { audioPlayer } from '@/game/audio/audioPlayer';

export function MuteButton() {
  const muted = useSyncExternalStore(audioPlayer.subscribe, audioPlayer.isMuted);
  return (
    <button type="button" className="link-button" aria-pressed={!muted} onClick={() => audioPlayer.setMuted(!muted)}>
      Sound: {muted ? 'off' : 'on'}
    </button>
  );
}
