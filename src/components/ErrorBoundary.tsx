import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Keep UI ErrorBoundary caught an error:', error, info);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-bg px-4 py-10">
          <div className="w-full max-w-md rounded-3xl border border-black/5 bg-white p-6 text-center shadow-xl sm:p-8">
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-spend-bg text-spend">
              <AlertTriangle size={22} />
            </div>

            <h1 className="mt-4 text-xl font-semibold tracking-tight text-ink">
              Something went wrong
            </h1>
            <p className="mt-1.5 text-sm text-ink/60">
              Your financial data in OneDrive and local cache is safe. Try
              recovering the view or reloading the app.
            </p>

            {import.meta.env.DEV && this.state.errorMessage && (
              <pre className="mt-4 max-h-32 overflow-auto rounded-xl bg-slate-bg p-3 text-left font-mono text-xs text-spend">
                {this.state.errorMessage}
              </pre>
            )}

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={this.handleReset}
                className="h-11 rounded-xl border border-black/10 bg-white px-4 text-sm font-medium text-ink transition hover:bg-slate-bg"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-white transition hover:bg-ink/90"
              >
                <RotateCcw size={15} /> Reload app
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}