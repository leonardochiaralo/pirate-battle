import { Assets, Rectangle, Texture, type Spritesheet } from 'pixi.js';

export interface GameTextures {
  readonly ships: Readonly<Record<string, Texture>>;
  readonly tiles: Readonly<Record<string, Texture>>;
  readonly ui: Readonly<Record<string, Texture>>;
  readonly water: Texture;
  readonly healthFill: { readonly player: Texture; readonly enemy: Texture };
}

const URLS = {
  ships: '/assets/ships.json',
  tiles: '/assets/tiles.json',
  ui: '/assets/ui_sheet.json',
  water: '/assets/water.webp',
} as const;
const ALL_URLS = Object.values(URLS);

/** `ui.layout.fill_rect` of the enemy health sprites in ui_sheet.json. */
const FILL_RECT = { x: 24, y: 12, width: 112, height: 15 } as const;

let cached: GameTextures | null = null;
let pending: Promise<GameTextures> | null = null;

async function loadSheet(url: string): Promise<Readonly<Record<string, Texture>>> {
  const sheet = await Assets.load<Spritesheet>(url);
  if (!sheet?.textures) throw new Error(`Spritesheet ${url} could not be loaded`);
  return sheet.textures;
}

function cropFill(ui: Readonly<Record<string, Texture>>, name: string): Texture {
  const { source, frame } = textureOf(ui, name);
  const { x, y, width, height } = FILL_RECT;
  return new Texture({ source, frame: new Rectangle(frame.x + x, frame.y + y, width, height) });
}

async function loadAll(): Promise<GameTextures> {
  const [ships, tiles, ui, water] = await Promise.all([
    loadSheet(URLS.ships),
    loadSheet(URLS.tiles),
    loadSheet(URLS.ui),
    Assets.load<Texture>(URLS.water),
  ]);
  if (!water) throw new Error('The water texture could not be loaded');
  water.source.addressMode = 'repeat';
  const healthFill = {
    player: cropFill(ui, 'enemy_health_fill_green'),
    enemy: cropFill(ui, 'enemy_health_fill_red'),
  };
  return { ships, tiles, ui, water, healthFill };
}

/** Failed entries would otherwise stay in Pixi's promise cache and make retries pointless. */
async function forgetFailedLoads(): Promise<void> {
  await Promise.all(ALL_URLS.map((url) => Assets.unload(url).catch(() => undefined)));
}

/**
 * Loads every texture once and shares it between matches. Textures live for the whole app;
 * sprites and containers belong to a match.
 */
export async function loadGameTextures(onProgress: (value: number) => void): Promise<GameTextures> {
  if (cached) {
    onProgress(1);
    return cached;
  }
  pending ??= loadAll()
    .then((textures) => {
      cached = textures;
      return textures;
    })
    .catch(async (error: unknown) => {
      await forgetFailedLoads();
      throw error;
    })
    .finally(() => {
      pending = null;
    });
  let done = 0;
  onProgress(0);
  // Every asset is cached by URL, so these calls only observe the shared load.
  const observers = ALL_URLS.map((url) =>
    Assets.load(url).then(
      () => {
        done += 1;
        onProgress(done / ALL_URLS.length);
      },
      () => undefined,
    ),
  );
  const textures = await pending;
  await Promise.all(observers);
  return textures;
}

export function textureOf(atlas: Readonly<Record<string, Texture>>, name: string): Texture {
  const texture = atlas[name];
  if (!texture) throw new Error(`Missing texture: ${name}`);
  return texture;
}
