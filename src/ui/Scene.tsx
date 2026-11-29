import type { ReactNode } from 'react';

interface SceneProps {
  children: ReactNode;
  wide?: boolean;
}

export function Scene({ children, wide = false }: SceneProps) {
  return (
    <main className="scene">
      <div className={`panel scene-panel ${wide ? 'scene-panel-wide' : ''}`}>{children}</div>
      <img className="scene-logo" src="/assets/ui/logo_jungle_gaming.svg" alt="Jungle Gaming" />
    </main>
  );
}
