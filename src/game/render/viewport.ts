export interface Viewport {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

/** Fits the whole arena in the available area, preserving its aspect ratio. */
export function fitArena(
  availableWidth: number,
  availableHeight: number,
  arenaWidth: number,
  arenaHeight: number,
): Viewport {
  const scale = Math.max(0.01, Math.min(availableWidth / arenaWidth, availableHeight / arenaHeight));
  return {
    scale,
    offsetX: (availableWidth - arenaWidth * scale) / 2,
    offsetY: (availableHeight - arenaHeight * scale) / 2,
  };
}
