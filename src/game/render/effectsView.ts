import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { SimEvent } from '../sim/types';
import { textureOf, type GameTextures } from './assetLoader';
import { Pool } from './pool';

interface Effect {
  readonly sprite: Sprite;
  frames: readonly Texture[];
  age: number;
  duration: number;
  fromScale: number;
  toScale: number;
  vx: number;
  vy: number;
  spin: number;
  fade: boolean;
}

interface EffectOptions {
  frames: readonly Texture[];
  x: number;
  y: number;
  duration: number;
  fromScale: number;
  toScale: number;
  tint?: number;
  vx?: number;
  vy?: number;
  spin?: number;
  fade?: boolean;
}

const DEBRIS_COUNT = 5;

/** Short-lived, purely cosmetic sprites driven by simulation events. */
export class EffectsView extends Container {
  private readonly active: Effect[] = [];
  private readonly pool: Pool<Effect>;
  private readonly explosion: readonly Texture[];
  private readonly smoke: readonly Texture[];
  private readonly debris: readonly Texture[];
  private readonly ripple: readonly Texture[];

  constructor(textures: GameTextures, ripple: Texture) {
    super();
    const ship = (name: string): Texture => textureOf(textures.ships, name);
    this.explosion = [ship('explosion_3'), ship('explosion_2'), ship('explosion_1')];
    this.smoke = [ship('explosion_3')];
    this.debris = [ship('wood_1'), ship('wood_2'), ship('wood_3'), ship('crew_1')];
    this.ripple = [ripple];
    this.pool = new Pool(() => ({
      sprite: new Sprite({ anchor: 0.5 }),
      frames: this.smoke,
      age: 0,
      duration: 1,
      fromScale: 1,
      toScale: 1,
      vx: 0,
      vy: 0,
      spin: 0,
      fade: true,
    }));
  }

  get activeCount(): number {
    return this.active.length;
  }

  handle(event: SimEvent): void {
    switch (event.type) {
      case 'shot':
        this.play({ frames: this.smoke, x: event.x, y: event.y, duration: 0.16, fromScale: 0.3, toScale: 0.65, tint: 0xffe9b0, vx: Math.cos(event.heading) * 60, vy: Math.sin(event.heading) * 60 });
        break;
      case 'hit':
        this.play({ frames: this.explosion, x: event.x, y: event.y, duration: 0.28, fromScale: 0.35, toScale: 0.6 });
        this.scatter(event.x, event.y, 2);
        break;
      case 'splash':
        this.play({ frames: this.ripple, x: event.x, y: event.y, duration: 0.5, fromScale: 0.2, toScale: 0.9, tint: 0xffffff });
        break;
      case 'obstacle_hit':
        this.play({ frames: this.smoke, x: event.x, y: event.y, duration: 0.3, fromScale: 0.3, toScale: 0.7, tint: 0xd8c39a });
        break;
      case 'rammed':
        this.play({ frames: this.ripple, x: event.x, y: event.y, duration: 0.45, fromScale: 0.4, toScale: 2.2, tint: 0xffd27a });
        break;
      case 'destroyed':
        this.play({ frames: this.explosion, x: event.x, y: event.y, duration: 0.55, fromScale: 0.7, toScale: 1.5 });
        this.play({ frames: this.ripple, x: event.x, y: event.y, duration: 0.8, fromScale: 0.4, toScale: 2, tint: 0xffffff });
        this.scatter(event.x, event.y, DEBRIS_COUNT);
        break;
      default:
        break;
    }
  }

  update(frameSeconds: number): void {
    let kept = 0;
    for (const effect of this.active) {
      effect.age += frameSeconds;
      const progress = effect.age / effect.duration;
      if (progress >= 1) {
        this.removeChild(effect.sprite);
        this.pool.release(effect);
        continue;
      }
      const { sprite } = effect;
      sprite.x += effect.vx * frameSeconds;
      sprite.y += effect.vy * frameSeconds;
      sprite.rotation += effect.spin * frameSeconds;
      sprite.scale.set(effect.fromScale + (effect.toScale - effect.fromScale) * progress);
      sprite.alpha = effect.fade ? 1 - progress * progress : 1;
      const frame = effect.frames[Math.floor(progress * effect.frames.length)];
      if (frame) sprite.texture = frame;
      this.active[kept] = effect;
      kept += 1;
    }
    this.active.length = kept;
  }

  private scatter(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + x;
      const texture = this.debris[i % this.debris.length];
      if (!texture) continue;
      this.play({ frames: [texture], x, y, duration: 0.9, fromScale: 0.9, toScale: 0.6, vx: Math.cos(angle) * 55, vy: Math.sin(angle) * 55, spin: 4 });
    }
  }

  private play(options: EffectOptions): void {
    const effect = this.pool.acquire();
    const { sprite } = effect;
    Object.assign(effect, { vx: 0, vy: 0, spin: 0, fade: true, age: 0 });
    effect.frames = options.frames;
    effect.duration = options.duration;
    effect.fromScale = options.fromScale;
    effect.toScale = options.toScale;
    effect.vx = options.vx ?? 0;
    effect.vy = options.vy ?? 0;
    effect.spin = options.spin ?? 0;
    effect.fade = options.fade ?? true;
    sprite.texture = options.frames[0] ?? sprite.texture;
    sprite.tint = options.tint ?? 0xffffff;
    sprite.position.set(options.x, options.y);
    sprite.rotation = 0;
    sprite.alpha = 1;
    sprite.scale.set(options.fromScale);
    this.addChild(sprite);
    this.active.push(effect);
  }

  /** Detached pooled sprites are not children, so they are destroyed explicitly. */
  disposePool(): void {
    while (this.pool.idle > 0) this.pool.acquire().sprite.destroy();
  }
}

export const createRippleGraphic = (): Graphics =>
  new Graphics().circle(0, 0, 28).stroke({ width: 5, color: 0xffffff, alpha: 0.9 });
