import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  /** Name of the region, shown in the message. */
  name: string;
  /** Changing this value clears the error (e.g. the active workspace). */
  resetKey?: unknown;
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** Keeps a crash in one region (a view, a panel) from blanking the whole window. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[robot-studio] ${this.props.name} crashed:`, error, info.componentStack);
  }

  componentDidUpdate(prev: Props): void {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className="empty" style={{ position: 'relative', minHeight: 160, height: '100%' }}>
        <div className="box">
          <h3>{this.props.name} hit an error</h3>
          <p style={{ userSelect: 'text', fontFamily: 'var(--mono)', fontSize: 12 }}>{this.state.error.message}</p>
          <button className="btn" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        </div>
      </div>
    );
  }
}
