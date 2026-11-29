import '@fontsource/lilita-one';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/800.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initProfiling } from '@/features/match/profiling';
import { startMocks } from '@/mocks/startMocks';
import { App } from './App';

startMocks();
initProfiling();

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
