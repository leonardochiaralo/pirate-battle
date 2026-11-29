import type { ButtonHTMLAttributes } from 'react';
import { audioPlayer } from '@/game/audio/audioPlayer';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary';
}

export function Button({ variant = 'primary', className = '', onClick, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={`button button-${variant} ${className}`}
      onClick={(event) => {
        audioPlayer.play('ui_click');
        onClick?.(event);
      }}
    />
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: string;
  label: string;
}

export function IconButton({ icon, label, className = '', type = 'button', ...rest }: IconButtonProps) {
  return (
    <button {...rest} type={type} className={`icon-button ${className}`} aria-label={label} title={label}>
      <img src={`/assets/ui/icon_${icon}.webp`} alt="" draggable={false} />
    </button>
  );
}
