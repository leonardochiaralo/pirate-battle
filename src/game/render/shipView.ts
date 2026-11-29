import { Container, Sprite } from 'pixi.js';
import { angleDelta } from '../sim/geometry';
import type { Ship, ShipKind } from '../sim/types';
import { textureOf, type GameTextures } from './assetLoader';

const SHIP_SCALE = 0.8;
const COLORS_PER_STAGE = 6;
/** Index of the color inside each damage stage of the provided ship sprites. */
const SHIP_COLOR: Record<ShipKind, number> = { player: 2, chaser: 3, shooter: 5 };
const FLASH_SECONDS = 0.12;
/** Half the atlas size; the insets come from `ui.layout.fill_rect` in ui_sheet.json. */
const BAR = { width: 80, height: 20, fillInsetX: 12, fillInsetY: 6, offsetY: -70 } as const;

/** 0 is pristine, 1 is damaged and 2 is heavily damaged. */
export function damageStage(healthRatio: number): 0 | 1 | 2 {
  if (healthRatio > 0.7) return 0;
  return healthRatio > 0.35 ? 1 : 2;
}

/** A pooled ship: sprite, fire and health bar. It only reads simulation state. */
export class ShipView extends Container {
  private readonly body = new Sprite();
  private readonly fire = new Sprite();
  private readonly bar = new Container();
  private readonly fill = new Sprite();
  private readonly textures: GameTextures;
  private flashSeconds = 0;

  constructor(textures: GameTextures) {
    super();
    this.textures = textures;
    this.body.anchor.set(0.5);
    this.body.scale.set(SHIP_SCALE);
    this.fire.texture = textureOf(textures.ships, 'fire_1');
    this.fire.anchor.set(0.5, 0.85);

    const frame = new Sprite(textureOf(textures.ui, 'enemy_health_frame'));
    frame.setSize(BAR.width, BAR.height);
    this.fill.position.set(BAR.fillInsetX, BAR.fillInsetY);
    this.bar.addChild(frame, this.fill);
    this.addChild(this.body, this.fire, this.bar);
  }

  bind(ship: Ship): void {
    this.visible = true;
    this.flashSeconds = 0;
    this.fill.texture = this.textures.healthFill[ship.team];
    this.update(ship, 1, 0, 0);
  }

  /** Enlarges the bar on small screens, where the arena is scaled down. */
  setBarScale(scale: number): void {
    this.bar.scale.set(scale);
  }

  flash(): void {
    this.flashSeconds = FLASH_SECONDS;
  }

  update(ship: Ship, alpha: number, frameSeconds: number, seconds: number): void {
    const x = ship.prevX + (ship.x - ship.prevX) * alpha;
    const y = ship.prevY + (ship.y - ship.prevY) * alpha;
    const heading = ship.prevHeading + angleDelta(ship.prevHeading, ship.heading) * alpha;
    const ratio = ship.health / ship.config.maxHealth;
    const stage = damageStage(ratio);

    this.position.set(x, y);
    this.body.rotation = heading - Math.PI / 2; // The sprite's bow points down.
    this.body.texture = textureOf(
      this.textures.ships,
      `ship_${SHIP_COLOR[ship.kind] + stage * COLORS_PER_STAGE}`,
    );

    this.flashSeconds = Math.max(0, this.flashSeconds - frameSeconds);
    this.body.tint = this.flashSeconds > 0 ? 0xff8a7a : 0xffffff;

    this.fire.visible = stage === 2;
    if (this.fire.visible) {
      const flicker = Math.sin(seconds * 14 + ship.id);
      this.fire.scale.set(0.75 + flicker * 0.08, 0.8 - flicker * 0.1);
      this.fire.position.set(Math.cos(heading) * -8, Math.sin(heading) * -8);
    }

    // The bar flips below the ship near the top border, so it is never cut.
    const below = y + BAR.offsetY < 4;
    const scale = this.bar.scale.x;
    this.bar.position.set((-BAR.width / 2) * scale, below ? -BAR.offsetY - BAR.height : BAR.offsetY - (scale - 1) * BAR.height);
    const inner = BAR.width - BAR.fillInsetX * 2;
    this.fill.setSize(Math.max(0.001, inner * ratio), BAR.height - BAR.fillInsetY * 2);
  }
}
