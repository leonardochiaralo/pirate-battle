/**
 * A match only starts from an explicit action. The intent lives in memory, so reloading
 * the combat screen abandons the match instead of starting another one.
 */
let current: string | null = null;

export function createMatchIntent(): { intent: string } {
  current = crypto.randomUUID();
  return { intent: current };
}

export function isValidIntent(state: unknown): boolean {
  if (typeof state !== 'object' || state === null || !('intent' in state)) return false;
  return current !== null && state.intent === current;
}

export function clearMatchIntent(): void {
  current = null;
}
