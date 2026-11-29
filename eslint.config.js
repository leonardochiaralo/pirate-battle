import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const PURE_SIM_MESSAGE = 'The simulation must stay free of rendering, UI and browser APIs.';

export default tseslint.config(
  { ignores: ['dist*', 'public', 'reports', 'playwright-report', 'test-results', '.vercel'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    files: ['src/game/sim/**/*.ts', 'src/game/config/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['pixi.js', 'react', 'react-dom', 'axios', '@/features/*', '@/api/*', '@/game/render/*', '@/game/session/*'], message: PURE_SIM_MESSAGE },
          ],
        },
      ],
      'no-restricted-globals': ['error', 'window', 'document', 'localStorage', 'performance', 'requestAnimationFrame'],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Use the seeded Rng.' }, { object: 'Date', property: 'now', message: 'Use simulation time.' }],
    },
  },
);
