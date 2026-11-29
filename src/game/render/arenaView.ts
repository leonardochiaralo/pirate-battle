import { Container, Graphics, Sprite, TilingSprite, type Texture } from 'pixi.js';
import { TILE_SIZE, type ArenaDefinition, type IslandDefinition } from '../config/arena';
import { textureOf, type GameTextures } from './assetLoader';

const SHEET_COLUMNS = 16;
const WATER_SCALE = 1.4;
const GRASS_ISLAND_COLUMN = 5;
const SHALLOWS = [
  { grow: 46, alpha: 0.16 },
  { grow: 24, alpha: 0.2 },
] as const;

const tileAt = (column: number, row: number): string => `tile_${row * SHEET_COLUMNS + column + 1}`;

/** Maps a tile of a variable-size island to the 3x3 sand island (corners, edges, center). */
function nineSlice(index: number, count: number): number {
  if (index === 0) return 0;
  return index === count - 1 ? 2 : 1;
}

function islandTile(island: IslandDefinition, column: number, row: number): string {
  if (island.kind === 'grass') return tileAt(GRASS_ISLAND_COLUMN + column, row);
  return tileAt(nineSlice(column, island.columns), nineSlice(row, island.rows));
}

function decorate(view: Container, textures: GameTextures, island: IslandDefinition, index: number): void {
  const palms = [tileAt(5, 4), tileAt(6, 4), tileAt(7, 4)];
  const spots = [
    [0.28, 0.3],
    [0.74, 0.66],
  ] as const;
  spots.forEach(([u, v], i) => {
    const name = i === 0 ? palms[index % palms.length] : tileAt(index % 3, 4);
    const sprite = new Sprite(textureOf(textures.tiles, name ?? palms[0] ?? ''));
    sprite.anchor.set(0.5);
    sprite.position.set(
      (island.column + island.columns * u) * TILE_SIZE,
      (island.row + island.rows * v) * TILE_SIZE,
    );
    view.addChild(sprite);
  });
}

export class ArenaView extends Container {
  private readonly water: TilingSprite;
  private readonly drift: boolean;

  constructor(arena: ArenaDefinition, textures: GameTextures, drift: boolean) {
    super();
    this.drift = drift;
    this.water = new TilingSprite({
      texture: textures.water,
      tileScale: { x: WATER_SCALE, y: WATER_SCALE },
      width: arena.width,
      height: arena.height,
    });
    this.addChild(this.water, this.createShallows(arena));
    arena.islands.forEach((island, index) => {
      this.addIsland(island, textures.tiles);
      decorate(this, textures, island, index);
    });
    for (const rock of arena.rocks) {
      const sprite = new Sprite(textureOf(textures.tiles, `tile_${rock.tile}`));
      sprite.anchor.set(0.5);
      sprite.position.set(rock.x, rock.y);
      sprite.setSize(rock.radius * 2.9);
      this.addChild(sprite);
    }
  }

  update(seconds: number): void {
    if (!this.drift) return;
    this.water.tilePosition.set(Math.sin(seconds * 0.35) * 14, seconds * 7);
  }

  private createShallows(arena: ArenaDefinition): Graphics {
    const graphics = new Graphics();
    for (const { grow, alpha } of SHALLOWS) {
      for (const island of arena.islands) {
        graphics
          .roundRect(
            island.column * TILE_SIZE - grow,
            island.row * TILE_SIZE - grow,
            island.columns * TILE_SIZE + grow * 2,
            island.rows * TILE_SIZE + grow * 2,
            44 + grow,
          )
          .fill({ color: 0xe6f7ff, alpha });
      }
      for (const rock of arena.rocks) {
        graphics.circle(rock.x, rock.y, rock.radius + grow * 0.7).fill({ color: 0xe6f7ff, alpha });
      }
    }
    return graphics;
  }

  private addIsland(island: IslandDefinition, tiles: Readonly<Record<string, Texture>>): void {
    for (let row = 0; row < island.rows; row += 1) {
      for (let column = 0; column < island.columns; column += 1) {
        const sprite = new Sprite(textureOf(tiles, islandTile(island, column, row)));
        sprite.position.set((island.column + column) * TILE_SIZE, (island.row + row) * TILE_SIZE);
        this.addChild(sprite);
      }
    }
  }
}
