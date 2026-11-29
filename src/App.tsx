import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { submitAllPending } from '@/api/matchSync';
import { queryClient } from '@/api/queryClient';
import { MenuPage } from '@/features/menu/MenuPage';
import { OptionsPage } from '@/features/options/OptionsPage';
import { ResultPage } from '@/features/result/ResultPage';
import { CrashScreen, ErrorBoundary } from '@/ui/ErrorBoundary';

const router = createBrowserRouter([
  {
    errorElement: <CrashScreen />,
    HydrateFallback: () => null,
    children: [
      { path: '/', element: <MenuPage /> },
      { path: '/options', element: <OptionsPage /> },
      {
        path: '/play',
        // PixiJS and the game are only downloaded when a match starts.
        lazy: async () => ({ Component: (await import('@/features/match/MatchPage')).MatchPage }),
      },
      { path: '/result', element: <ResultPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

/** Recovers submissions left by a previous visit and whenever the connection returns. */
function usePendingRecovery(): void {
  useEffect(() => {
    const recover = () => submitAllPending(queryClient);
    recover();
    window.addEventListener('online', recover);
    return () => window.removeEventListener('online', recover);
  }, []);
}

export function App() {
  usePendingRecovery();
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
