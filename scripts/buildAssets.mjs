// Generates the optimized runtime assets in public/assets from the originals in assets/.
import { mkdir, readFile, readdir, rm, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const SRC = path.resolve('assets');
const OUT = path.resolve('public/assets');
const TILE = 128; // retina tile size in pixels; the atlas declares scale 2
const COLUMNS = 16;
const GUTTER = 4;

const webp = (from, to, options = { quality: 90, alphaQuality: 100 }) =>
  sharp(from).webp(options).toFile(to);

async function buildShips() {
  const xml = await readFile(`${SRC}/spritesheet/ships_miscellaneous_sheet.xml`, 'utf8');
  const frames = {};
  for (const [, name, x, y, w, h] of xml.matchAll(
    /name="([^"]+)\.png" x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g,
  )) {
    frames[name] = { frame: { x: +x, y: +y, w: +w, h: +h } };
  }
  const image = `${SRC}/spritesheet/ships_miscellaneous_sheet.png`;
  await webp(image, `${OUT}/ships.webp`, { lossless: true });
  await writeAtlas('ships', frames, { w: 1024, h: 512 }, '1');
}

const tileNumber = (column, row) => row * COLUMNS + column + 1;

function grid(firstColumn, columns, rows) {
  return Array.from({ length: columns * rows }, (_, i) =>
    tileNumber(firstColumn + (i % columns), Math.floor(i / columns)),
  );
}

const WATER_TILE = 73;
const USED_TILES = [
  ...grid(0, 3, 3), // sand island
  ...grid(5, 4, 4), // grass island
  ...[0, 1, 2].flatMap((column) => [tileNumber(column, 3), tileNumber(column, 4)]), // rocks
  ...[5, 6, 7].map((column) => tileNumber(column, 4)), // palms
];

const extractTile = (number) =>
  sharp(`${SRC}/tilesheet/tiles_sheet_retina.png`).extract({
    left: ((number - 1) % COLUMNS) * TILE,
    top: Math.floor((number - 1) / COLUMNS) * TILE,
    width: TILE,
    height: TILE,
  });

/** Packs only the used tiles, extruding their edges so filtering never samples a neighbor. */
async function buildTiles() {
  const cell = TILE + GUTTER * 2;
  const perRow = 8;
  const size = { w: cell * perRow, h: cell * Math.ceil(USED_TILES.length / perRow) };
  const frames = {};
  const layers = await Promise.all(
    USED_TILES.map(async (number, index) => {
      const left = (index % perRow) * cell;
      const top = Math.floor(index / perRow) * cell;
      frames[`tile_${number}`] = { frame: { x: left + GUTTER, y: top + GUTTER, w: TILE, h: TILE } };
      const edge = { top: GUTTER, bottom: GUTTER, left: GUTTER, right: GUTTER, extendWith: 'copy' };
      return { input: await extractTile(number).extend(edge).png().toBuffer(), left, top };
    }),
  );
  const canvas = { width: size.w, height: size.h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } };
  await sharp({ create: canvas }).composite(layers).webp({ lossless: true }).toFile(`${OUT}/tiles.webp`);
  await writeAtlas('tiles', frames, size, '2');
  // Standalone and power of two, so the GPU repeats it without seams.
  await extractTile(WATER_TILE).webp({ quality: 92 }).toFile(`${OUT}/water.webp`);
}

async function buildUiAtlas() {
  const atlas = JSON.parse(await readFile(`${SRC}/spritesheet/ui_sheet.json`, 'utf8'));
  await webp(`${SRC}/spritesheet/ui_sheet.png`, `${OUT}/ui_sheet.webp`);
  atlas.meta.image = 'ui_sheet.webp';
  await writeFile(`${OUT}/ui_sheet.json`, JSON.stringify(atlas));
}

async function writeAtlas(name, frames, size, scale) {
  const meta = { image: `${name}.webp`, format: 'RGBA8888', size, scale };
  await writeFile(`${OUT}/${name}.json`, JSON.stringify({ frames, meta }));
}

async function buildUiImages() {
  await mkdir(`${OUT}/ui`, { recursive: true });
  for (const family of ['controls', 'hud', 'menu']) {
    const dir = `${SRC}/png/retina/ui/${family}`;
    for (const file of await readdir(dir)) {
      if (file.endsWith('.png')) {
        await webp(`${dir}/${file}`, `${OUT}/ui/${file.replace('.png', '.webp')}`);
      }
    }
  }
  await webp(`${SRC}/ui_scene_background.png`, `${OUT}/ui/scene_background.webp`);
  await copyFile(`${SRC}/logo_jungle_gaming.svg`, `${OUT}/ui/logo_jungle_gaming.svg`);
}

/** Long ambience loops are downmixed to mono 22.05 kHz, a quarter of the original size. */
function downmix(buffer) {
  const dataAt = buffer.indexOf('data', 12, 'latin1');
  const length = buffer.readUInt32LE(dataAt + 4);
  const start = dataAt + 8;
  const frames = Math.floor(length / 8); // two stereo 16-bit frames per output sample
  const out = Buffer.alloc(44 + frames * 2);
  out.write('RIFF', 0, 'latin1');
  out.writeUInt32LE(36 + frames * 2, 4);
  out.write('WAVEfmt ', 8, 'latin1');
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(22050, 24);
  out.writeUInt32LE(44100, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36, 'latin1');
  out.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i += 1) {
    const at = start + i * 8;
    const sum =
      buffer.readInt16LE(at) +
      buffer.readInt16LE(at + 2) +
      buffer.readInt16LE(at + 4) +
      buffer.readInt16LE(at + 6);
    out.writeInt16LE(Math.round(sum / 4), 44 + i * 2);
  }
  return out;
}

async function buildSounds() {
  await mkdir(`${OUT}/sounds`, { recursive: true });
  for (const file of await readdir(`${SRC}/sounds`)) {
    if (!file.endsWith('.wav')) continue;
    const buffer = await readFile(`${SRC}/sounds/${file}`);
    const isLoop = file.endsWith('_loop.wav');
    await writeFile(`${OUT}/sounds/${file}`, isLoop ? downmix(buffer) : buffer);
  }
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
await Promise.all([buildShips(), buildTiles(), buildUiAtlas(), buildUiImages(), buildSounds()]);
console.log('Assets written to public/assets');
