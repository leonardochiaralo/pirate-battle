import type { FrameReport } from '@/game/session/frameStats';

const FLAG = 'pirate-battle:profile';
let lastReport: FrameReport | null = null;

/** `?profile=1` on any page shows the frame report on the result screen for this tab. */
export function initProfiling(): void {
  if (new URLSearchParams(window.location.search).get('profile') !== '1') return;
  try {
    sessionStorage.setItem(FLAG, '1');
  } catch {
    // Profiling is optional.
  }
}

export function isProfiling(): boolean {
  try {
    return sessionStorage.getItem(FLAG) === '1';
  } catch {
    return false;
  }
}

export function setLastReport(report: FrameReport): void {
  lastReport = report;
}

export const getLastReport = (): FrameReport | null => (isProfiling() ? lastReport : null);
