import { Application, Container, Sprite, type Texture } from 'pixi.js';
import { clamp } from '../sim/geometry';
import type { Projectile, Ship, SimEvent, World } from '../sim/types';
import { ArenaView } from './arenaView';
import { textureOf, type GameTextures } from './assetLoader';
import { createRippleGraphic, EffectsView } from './effectsView';
import { Pool } from './pool';
import { ShipView } from './shipView';
import { fitArena } from './viewport';

const MAX_RESOLUTION = 2;
/** Below this arena scale the health bars stop shrinking with the arena. */
const BAR_REFERENCE_SCALE = 0.6;
const MAX_BAR_SCALE = 1.6;
const SHAKE_SECONDS = 0.25;
const SHAKE_DISTANCE = 7;

export interface RendererOptions {
  readonly host: HTMLElement;
  readonly world: World;
  readonly textures: GameTextures;
  readonly reducedMotion: boolean;
}

/** Draws the world. It never changes simulation state. */
export class GameRenderer {
  private readonly app: Application;
  private readonly host: HTMLElement;
  private readonly world: World;
  private readonly textures: GameTextures;
  private readonly reducedMotion: boolean;
  private readonly root = new Container();
  private readonly projectileLayer = new Container();
  private readonly shipLayer = new Container();
  private readonly arenaView: ArenaView;
  private readonly effects: EffectsView;
  private readonly rippleTexture: Texture;
  private readonly shipViews = new Map<number, ShipView>();
  private readonly projectileViews = new Map<number, Sprite>();
  private readonly shipPool: Pool<ShipView>;
  private readonly projectilePool: Pool<Sprite>;
  private readonly observer: ResizeObserver;
  private barScale = 1;
  private shakeSeconds = 0;
  private offsetX = 0;
  private offsetY = 0;
  private visualSeconds = 0;

  private constructor(app: Application, options: RendererOptions) {
    this.app = app;
    this.host = options.host;
    this.world = options.world;
    this.textures = options.textures;
    this.reducedMotion = options.reducedMotion;
    this.arenaView = new ArenaView(options.world.arena, options.textures, !options.reducedMotion);

    const ripple = createRippleGraphic();
    this.rippleTexture = app.renderer.generateTexture({ target: ripple, resolution: 2 });
    ripple.destroy();
    this.effects = new EffectsView(options.textures, this.rippleTexture);

    this.shipPool = new Pool(() => new ShipView(this.textures));
    this.projectilePool = new Pool(
      () => new Sprite({ texture: textureOf(this.textures.ships, 'cannon_ball'), anchor: 0.5 }),
    );

    this.root.addChild(this.arenaView, this.projectileLayer, this.shipLayer, this.effects);
    app.stage.addChild(this.root);
    app.canvas.setAttribute('aria-hidden', 'true');
    this.host.appendChild(app.canvas);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(this.host);
    this.resize();
  }

  static async create(options: RendererOptions): Promise<GameRenderer> {
    const app = new Application();
    await app.init({
      width: options.world.arena.width,
      height: options.world.arena.height,
      background: 0x1b95b8,
      antialias: true,
      autoDensity: true,
      autoStart: false,
      sharedTicker: false,
      preference: 'webgl',
      resolution: Math.min(window.devicePixelRatio || 1, MAX_RESOLUTION),
    });
    return new GameRenderer(app, options);
  }

  get entityCount(): number {
    return this.shipViews.size + this.projectileViews.size + this.effects.activeCount;
  }

  handleEvents(events: readonly SimEvent[]): void {
    for (const event of events) {
      this.effects.handle(event);
      if (event.type === 'hit') this.shipViews.get(event.shipId)?.flash();
      const playerHurt = event.type === 'hit' && event.kind === 'player';
      if (playerHurt || event.type === 'rammed') this.shakeSeconds = SHAKE_SECONDS;
    }
  }

  render(alpha: number, frameSeconds: number): void {
    this.visualSeconds += frameSeconds;
    this.arenaView.update(this.visualSeconds);
    this.syncShips(alpha, frameSeconds);
    this.syncProjectiles(alpha);
    this.effects.update(frameSeconds);
    this.applyShake(frameSeconds);
    this.app.render();
  }

  destroy(): void {
    this.observer.disconnect();
    for (const view of this.shipViews.values()) this.shipPool.release(view);
    for (const view of this.projectileViews.values()) this.projectilePool.release(view);
    this.shipLayer.removeChildren();
    this.projectileLayer.removeChildren();
    while (this.shipPool.idle > 0) this.shipPool.acquire().destroy({ children: true });
    while (this.projectilePool.idle > 0) this.projectilePool.acquire().destroy();
    this.effects.disposePool();
    this.shipViews.clear();
    this.projectileViews.clear();
    this.rippleTexture.destroy(true);
    // Atlas textures are shared between matches, so only the display objects are destroyed.
    this.app.destroy({ removeView: true }, { children: true, texture: false, textureSource: false });
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.host;
    if (clientWidth === 0 || clientHeight === 0) return;
    const { width, height } = this.world.arena;
    const viewport = fitArena(clientWidth, clientHeight, width, height);
    this.app.renderer.resolution = Math.min(window.devicePixelRatio || 1, MAX_RESOLUTION);
    this.app.renderer.resize(width * viewport.scale, height * viewport.scale);
    this.root.scale.set(viewport.scale);
    this.barScale = clamp(BAR_REFERENCE_SCALE / viewport.scale, 1, MAX_BAR_SCALE);
    for (const view of this.shipViews.values()) view.setBarScale(this.barScale);
    this.app.canvas.style.left = `${viewport.offsetX}px`;
    this.app.canvas.style.top = `${viewport.offsetY}px`;
    // Resizing clears the canvas, also while paused.
    this.app.render();
  }

  private syncShips(alpha: number, frameSeconds: number): void {
    const { player, enemies } = this.world;
    const seen = new Set<number>();
    const draw = (ship: Ship): void => {
      if (!ship.alive) return;
      seen.add(ship.id);
      let view = this.shipViews.get(ship.id);
      if (!view) {
        view = this.shipPool.acquire();
        view.setBarScale(this.barScale);
        view.bind(ship);
        this.shipViews.set(ship.id, view);
        this.shipLayer.addChild(view);
      }
      view.update(ship, alpha, frameSeconds, this.visualSeconds);
    };
    enemies.forEach(draw);
    draw(player);
    this.releaseMissing(this.shipViews, seen, this.shipPool);
  }

  private syncProjectiles(alpha: number): void {
    const seen = new Set<number>();
    for (const projectile of this.world.projectiles) {
      seen.add(projectile.id);
      this.drawProjectile(projectile, alpha);
    }
    this.releaseMissing(this.projectileViews, seen, this.projectilePool);
  }

  private drawProjectile(projectile: Projectile, alpha: number): void {
    let view = this.projectileViews.get(projectile.id);
    if (!view) {
      view = this.projectilePool.acquire();
      view.tint = projectile.team === 'player' ? 0xffffff : 0xff9c8c;
      view.scale.set((projectile.radius * 2.6) / 10);
      this.projectileViews.set(projectile.id, view);
      this.projectileLayer.addChild(view);
    }
    view.position.set(
      projectile.prevX + (projectile.x - projectile.prevX) * alpha,
      projectile.prevY + (projectile.y - projectile.prevY) * alpha,
    );
  }

  private releaseMissing<T extends Container>(views: Map<number, T>, seen: Set<number>, pool: Pool<T>): void {
    for (const [id, view] of views) {
      if (seen.has(id)) continue;
      view.removeFromParent();
      views.delete(id);
      pool.release(view);
    }
  }

  private applyShake(frameSeconds: number): void {
    this.shakeSeconds = Math.max(0, this.shakeSeconds - frameSeconds);
    const strength = this.reducedMotion ? 0 : (this.shakeSeconds / SHAKE_SECONDS) * SHAKE_DISTANCE;
    this.offsetX = Math.sin(this.visualSeconds * 90) * strength;
    this.offsetY = Math.cos(this.visualSeconds * 77) * strength;
    this.root.position.set(this.offsetX * this.root.scale.x, this.offsetY * this.root.scale.y);
  }
}
