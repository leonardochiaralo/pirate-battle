import type { SimEvent } from '../sim/types';

export type SoundName =
  | 'cannon_broadside' | 'cannon_fire_1' | 'cannon_fire_2' | 'cannonball_water_hit_1'
  | 'game_complete' | 'game_over' | 'game_pause' | 'game_resume' | 'game_start' | 'health_low'
  | 'score_point' | 'ship_collision' | 'ship_explosion_1' | 'ship_wood_hit_1' | 'time_warning'
  | 'ui_click' | 'ui_back' | 'ocean_ambience_loop';

const VOLUME: Partial<Record<SoundName, number>> = {
  ocean_ambience_loop: 0.25,
  cannonball_water_hit_1: 0.3,
  score_point: 0.5,
};
const MUTE_KEY = 'pirate-battle:v1:muted';

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

/** Audio is optional: every failure is silent and never blocks the game. */
class AudioPlayer {
  private context: AudioContext | null = null;
  private readonly buffers = new Map<SoundName, Promise<AudioBuffer | null>>();
  private readonly listeners = new Set<() => void>();
  private ambience: AudioBufferSourceNode | null = null;
  private ambienceRequest = 0;
  private muted = readMuted();

  readonly isMuted = (): boolean => this.muted;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem(MUTE_KEY, String(muted));
    } catch {
      // Storage may be unavailable; the choice still applies to this visit.
    }
    if (muted) this.suspend();
    else void this.context?.resume().catch(() => undefined);
    this.listeners.forEach((listener) => listener());
  }

  play(name: SoundName): void {
    if (this.muted) return;
    void this.start(name, false);
  }

  startAmbience(): void {
    this.stopAmbience();
    if (this.muted) return;
    const request = this.ambienceRequest;
    void this.start('ocean_ambience_loop', true).then((source) => {
      if (request !== this.ambienceRequest) source?.stop();
      else this.ambience = source;
    });
  }

  stopAmbience(): void {
    this.ambienceRequest += 1;
    try {
      this.ambience?.stop();
    } catch {
      // Already stopped.
    }
    this.ambience = null;
  }

  handleEvents(events: readonly SimEvent[]): void {
    for (const event of events) {
      if (event.type === 'shot') {
        if (event.slot !== 'front') this.play('cannon_broadside');
        else this.play(event.shooter === 'player' ? 'cannon_fire_1' : 'cannon_fire_2');
      } else if (event.type === 'hit') this.play('ship_wood_hit_1');
      else if (event.type === 'rammed') this.play('ship_collision');
      else if (event.type === 'destroyed') this.play('ship_explosion_1');
      else if (event.type === 'scored') this.play('score_point');
      else if (event.type === 'splash') this.play('cannonball_water_hit_1');
      else if (event.type === 'ended') this.play(event.reason === 'time_up' ? 'game_complete' : 'game_over');
    }
  }

  private suspend(): void {
    void this.context?.suspend().catch(() => undefined);
  }

  private async start(name: SoundName, loop: boolean): Promise<AudioBufferSourceNode | null> {
    try {
      this.context ??= new AudioContext();
      const { context } = this;
      if (context.state === 'suspended') void context.resume().catch(() => undefined);
      const buffer = await this.load(context, name);
      if (!buffer || this.muted) return null;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.loop = loop;
      gain.gain.value = VOLUME[name] ?? 0.45;
      source.connect(gain).connect(context.destination);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start();
      return source;
    } catch {
      return null;
    }
  }

  private load(context: AudioContext, name: SoundName): Promise<AudioBuffer | null> {
    const existing = this.buffers.get(name);
    if (existing) return existing;
    const request = fetch(`/assets/sounds/${name}.wav`)
      .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(name))))
      .then((data) => context.decodeAudioData(data))
      .catch(() => {
        this.buffers.delete(name);
        return null;
      });
    this.buffers.set(name, request);
    return request;
  }
}

export const audioPlayer = new AudioPlayer();
