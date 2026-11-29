export const TILE_SIZE = 64;
export const ARENA_COLUMNS = 28;
export const ARENA_ROWS = 16;
export const ARENA_WIDTH = ARENA_COLUMNS * TILE_SIZE;
export const ARENA_HEIGHT = ARENA_ROWS * TILE_SIZE;

export interface IslandDefinition {
  readonly kind: 'sand' | 'grass';
  readonly column: number;
  readonly row: number;
  readonly columns: number;
  readonly rows: number;
}

export interface RockDefinition {
  readonly tile: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface ArenaDefinition {
  readonly width: number;
  readonly height: number;
  readonly playerStart: { readonly x: number; readonly y: number; readonly heading: number };
  readonly islands: readonly IslandDefinition[];
  readonly rocks: readonly RockDefinition[];
}

export const DEFAULT_ARENA: ArenaDefinition = {
  width: ARENA_WIDTH,
  height: ARENA_HEIGHT,
  playerStart: { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2 + 40, heading: -Math.PI / 2 },
  islands: [
    { kind: 'grass', column: 4, row: 3, columns: 4, rows: 4 },
    { kind: 'sand', column: 19, row: 2, columns: 4, rows: 3 },
    { kind: 'sand', column: 6, row: 10, columns: 3, rows: 3 },
    { kind: 'grass', column: 19, row: 9, columns: 4, rows: 4 },
  ],
  rocks: [
    { tile: 49, x: 13 * TILE_SIZE, y: 3 * TILE_SIZE, radius: 22 },
    { tile: 51, x: 14.5 * TILE_SIZE, y: 13 * TILE_SIZE, radius: 22 },
  ],
};
