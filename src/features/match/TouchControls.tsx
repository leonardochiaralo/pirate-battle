import type { PointerEvent } from 'react';
import type { GameAction, InputController } from '@/game/input/inputController';

interface ControlDefinition {
  action: GameAction;
  icon: string;
  label: string;
}

const STEERING: readonly ControlDefinition[] = [
  { action: 'turnLeft', icon: 'turn_left', label: 'Turn left' },
  { action: 'thrust', icon: 'forward', label: 'Sail forward' },
  { action: 'turnRight', icon: 'turn_right', label: 'Turn right' },
];

const WEAPONS: readonly ControlDefinition[] = [
  { action: 'fireLeft', icon: 'fire_left', label: 'Fire left broadside' },
  { action: 'fireFront', icon: 'fire_front', label: 'Fire front cannon' },
  { action: 'fireRight', icon: 'fire_right', label: 'Fire right broadside' },
];

function Control({ input, action, icon, label }: ControlDefinition & { input: InputController }) {
  const release = (event: PointerEvent<HTMLButtonElement>) => input.release(action, `pointer-${event.pointerId}`);
  return (
    <button
      type="button"
      tabIndex={-1}
      className={`icon-button touch-control touch-${action}`}
      aria-label={label}
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        input.press(action, `pointer-${event.pointerId}`);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(event) => event.preventDefault()}
    >
      <img src={`/assets/ui/icon_${icon}.webp`} alt="" draggable={false} />
    </button>
  );
}

export function TouchControls({ input }: { input: InputController }) {
  return (
    <>
      <div className="touch-group touch-steering" role="group" aria-label="Steering">
        {STEERING.map((control) => <Control key={control.action} input={input} {...control} />)}
      </div>
      <div className="touch-group touch-weapons" role="group" aria-label="Weapons">
        {WEAPONS.map((control) => <Control key={control.action} input={input} {...control} />)}
      </div>
    </>
  );
}
