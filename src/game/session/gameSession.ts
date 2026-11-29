import { audioPlayer } from '../audio/audioPlayer';
import { InputController } from '../input/inputController';
import type { GameTextures } from '../render/assetLoader';
import { GameRenderer } from '../render/gameRenderer';
import { FixedClock } from '../sim/fixedClock';
import { stepWorld } from '../sim/step';
import { TICK_SECONDS, type EndReason, type MatchSetup, type SimEvent, type World } from '../sim/types';
import { createWorld, elapsedSeconds, remainingSeconds } from '../sim/world';
import { FrameStats, type FrameReport } from './frameStats';
import { HudStore, type HudSnapshot, type SessionPhase } from './hudStore';

export interface MatchOutcome {
  readonly score: number;
  readonly durationMs: number;
  readonly endReason: EndReason;
}

export interface SessionOptions {
  readonly host: HTMLElement;
  readonly setup: MatchSetup;
  readonly textures: GameTextures;
  readonly reducedMotion: boolean;
  /** Called in the tick that ends the match, so the result can be persisted at once. */
  readonly onEnded: (outcome: MatchOutcome) => void;
  /** Called after the closing explosion, when the result should open. */
  readonly onFinished: () => void;
  readonly startFrozen?: boolean;
}

/** Time left on screen before the result opens, so the last explosion can be seen. */
const END_DELAY_SECONDS = 0.9;
const LOW_HEALTH_RATIO = 0.3;
const TIME_WARNING_SECONDS = 10;

/** Owns one match: simulation, rendering, input and browser lifecycle. */
export class GameSession {
  readonly input: InputController;
  readonly hud: HudStore;
  readonly world: World;
  private readonly renderer: GameRenderer;
  private readonly options: SessionOptions;
  private readonly clock = new FixedClock();
  private readonly stats = new FrameStats();
  private readonly frozenEvents: SimEvent[] = [];
  private phase: SessionPhase = 'running';
  private frameHandle = 0;
  private lastFrameAt = 0;
  private endDelay = END_DELAY_SECONDS;
  private finished = false;
  private disposed = false;
  private frozen = false;
  private lowHealthWarned = false;
  private timeWarned = false;

  private constructor(options: SessionOptions, world: World, renderer: GameRenderer) {
    this.options = options;
    this.world = world;
    this.renderer = renderer;
    this.frozen = options.startFrozen ?? false;
    this.hud = new HudStore(this.createSnapshot());
    this.input = new InputController(() => this.pause());
    window.addEventListener('blur', this.handleInterruption);
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  /** Returns null when the caller was disposed while Pixi was still initializing. */
  static async create(options: SessionOptions, isCancelled: () => boolean): Promise<GameSession | null> {
    const world = createWorld(options.setup);
    const { host, textures, reducedMotion } = options;
    const renderer = await GameRenderer.create({ host, world, textures, reducedMotion });
    if (isCancelled()) {
      renderer.destroy();
      return null;
    }
    return new GameSession(options, world, renderer);
  }

  start(): void {
    this.input.setEnabled(true);
    audioPlayer.play('game_start');
    audioPlayer.startAmbience();
    this.renderer.render(1, 0);
    this.lastFrameAt = performance.now();
    this.frameHandle = requestAnimationFrame(this.handleFrame);
    if (document.hidden) this.pause();
  }

  pause(): void {
    if (this.phase !== 'running' || this.disposed) return;
    this.phase = 'paused';
    this.input.setEnabled(false);
    audioPlayer.stopAmbience();
    audioPlayer.play('game_pause');
    this.publish();
  }

  resume(): void {
    if (this.phase !== 'paused' || this.disposed) return;
    this.phase = 'running';
    this.clock.reset();
    this.lastFrameAt = performance.now();
    this.input.setEnabled(true);
    audioPlayer.play('game_resume');
    audioPlayer.startAmbience();
    this.publish();
  }

  getFrameReport(): FrameReport {
    return this.stats.report();
  }

  /** Test instrumentation: stops real time; `stepFrozen` then advances whole ticks. */
  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
    this.clock.reset();
  }

  stepFrozen(milliseconds: number): SimEvent[] {
    this.frozenEvents.length = 0;
    const ticks = Math.round(milliseconds / 1000 / TICK_SECONDS);
    if (this.phase === 'running') this.simulate(ticks, this.frozenEvents);
    this.renderer.render(1, ticks * TICK_SECONDS);
    this.publish();
    return [...this.frozenEvents];
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frameHandle);
    window.removeEventListener('blur', this.handleInterruption);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.input.dispose();
    audioPlayer.stopAmbience();
    this.renderer.destroy();
  }

  private readonly handleInterruption = (): void => this.pause();

  private readonly handleVisibility = (): void => {
    if (document.hidden) this.pause();
  };

  private readonly handleFrame = (now: number): void => {
    if (this.disposed) return;
    this.frameHandle = requestAnimationFrame(this.handleFrame);
    const frameSeconds = Math.max(0, (now - this.lastFrameAt) / 1000);
    this.lastFrameAt = now;
    if (this.phase === 'paused' || (this.frozen && this.phase === 'running')) return;

    if (this.phase === 'running') {
      this.stats.record(frameSeconds * 1000, this.renderer.entityCount);
      this.simulate(this.clock.advance(frameSeconds));
    }
    this.renderer.render(this.phase === 'running' ? this.clock.alpha : 1, Math.min(frameSeconds, 0.1));
    if (this.phase === 'ended') this.countdownToResult(frameSeconds);
    this.publish();
  };

  private simulate(ticks: number, log?: SimEvent[]): void {
    for (let i = 0; i < ticks && !this.world.endReason; i += 1) {
      stepWorld(this.world, this.input.read());
      this.renderer.handleEvents(this.world.events);
      audioPlayer.handleEvents(this.world.events);
      log?.push(...this.world.events);
    }
    this.playWarnings();
    if (this.world.endReason && this.phase === 'running') {
      this.phase = 'ended';
      this.input.setEnabled(false);
      audioPlayer.stopAmbience();
      this.options.onEnded({
        score: this.world.score,
        durationMs: Math.round(elapsedSeconds(this.world) * 1000),
        endReason: this.world.endReason,
      });
    }
  }

  private countdownToResult(frameSeconds: number): void {
    this.endDelay -= frameSeconds;
    if (this.endDelay > 0 || this.finished) return;
    this.finished = true;
    this.options.onFinished();
  }

  private playWarnings(): void {
    const { player } = this.world;
    if (!this.lowHealthWarned && player.alive && player.health <= player.config.maxHealth * LOW_HEALTH_RATIO) {
      this.lowHealthWarned = true;
      audioPlayer.play('health_low');
    }
    if (!this.timeWarned && remainingSeconds(this.world) <= TIME_WARNING_SECONDS) {
      this.timeWarned = true;
      audioPlayer.play('time_warning');
    }
  }

  private publish(): void {
    this.hud.publish(this.createSnapshot());
  }

  private createSnapshot(): HudSnapshot {
    return {
      phase: this.phase,
      health: this.world.player.health,
      maxHealth: this.world.player.config.maxHealth,
      score: this.world.score,
      remainingSeconds: Math.ceil(remainingSeconds(this.world)),
    };
  }
}
