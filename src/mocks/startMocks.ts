import { applyScenarioFromUrl } from './scenarios';

let settled: Promise<void> = Promise.resolve();

async function start(): Promise<void> {
  try {
    if (!('serviceWorker' in navigator)) return;
    const [{ setupWorker }, { handlers }] = await Promise.all([import('msw/browser'), import('./handlers')]);
    await setupWorker(...handlers).start({
      quiet: true,
      onUnhandledFrame: 'bypass',
      serviceWorker: { url: '/mockApiWorker.js' },
    });
  } catch (error) {
    // The game stays playable; the ranking and the history show their error states.
    console.warn('The mock API could not start.', error);
  }
}

/** Never blocks rendering: only API requests wait for the worker. */
export function startMocks(): void {
  applyScenarioFromUrl();
  settled = start();
}

export const whenMocksSettled = (): Promise<void> => settled;
