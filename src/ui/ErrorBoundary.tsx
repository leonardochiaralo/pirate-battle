import { Component, type ReactNode } from 'react';

interface State {
  failed: boolean;
}

export function CrashScreen() {
  return (
    <main className="scene">
      <div className="panel scene-panel" role="alert">
        <h1>Man overboard!</h1>
        <p>Something unexpected happened.</p>
        <a className="link-button" href="/">Back to the main menu</a>
      </div>
    </main>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return <CrashScreen />;
  }
}
