import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('FileSure ErrorBoundary caught:', error, info);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <section className="error-panel" role="alert">
        <div className="error-panel__icon" aria-hidden="true">
          <AlertTriangle size={22} strokeWidth={1.85} />
        </div>
        <h2 className="error-panel__title">Unable to display this section</h2>
        <p className="error-panel__text">{this.state.message}</p>
        <div className="error-panel__actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={this.handleReset}
          >
            <RotateCcw size={14} strokeWidth={1.9} aria-hidden="true" />
            <span>Retry section</span>
          </button>
        </div>
      </section>
    );
  }
}
