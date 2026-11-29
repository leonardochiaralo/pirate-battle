import type { z } from 'zod';

export const STORAGE_PREFIX = 'pirate-battle:v1:';

/** Reads and validates a value. Missing, corrupted or inaccessible data yields null. */
export function readStored<T>(key: string, schema: z.ZodType<T>): T | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    if (raw === null) return null;
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeStored(key: string): void {
  try {
    localStorage.removeItem(STORAGE_PREFIX + key);
  } catch {
    // Nothing to remove when storage is unavailable.
  }
}

export function listStoredKeys(prefix: string): string[] {
  try {
    const full = STORAGE_PREFIX + prefix;
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(full))
      .map((key) => key.slice(STORAGE_PREFIX.length));
  } catch {
    return [];
  }
}
