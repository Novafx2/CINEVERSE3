import React from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import { CinverseLogo } from './CinverseLogo';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scope?: 'app' | 'route' | 'admin' | 'widget';
  silent?: boolean;
  resetKey?: string | number;
  onNavigateHome?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      error
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error(`[CINEVERSE ErrorBoundary:${this.props.scope || 'app'}]`, error, errorInfo);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (
      this.state.hasError &&
      this.props.resetKey !== undefined &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState({ hasError: false, error: null });
    }
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, error: null });
  };

  handleReload = (): void => {
    try {
      window.location.reload();
    } catch {
      this.handleRetry();
    }
  };

  handleGoHome = (): void => {
    this.setState({ hasError: false, error: null });
    if (this.props.onNavigateHome) {
      this.props.onNavigateHome();
    } else {
      try {
        window.history.pushState({}, '', '/');
        window.dispatchEvent(new PopStateEvent('popstate'));
      } catch {
        this.handleReload();
      }
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.props.silent) {
      return null;
    }

    const message =
      this.state.error?.message || 'An unexpected rendering issue occurred while loading this view.';
    const isRouteOrAdmin = this.props.scope === 'route' || this.props.scope === 'admin';

    return (
      <div
        role="alert"
        className={`${
          isRouteOrAdmin ? 'min-h-[52vh] py-14 px-4' : 'min-h-screen py-16 px-4 bg-[#070406] text-white'
        } flex items-center justify-center`}
      >
        <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#12101A]/95 p-6 sm:p-8 text-center shadow-2xl">
          <CinverseLogo variant="dark" alt="CINEVERSE" className="h-7 w-auto mx-auto mb-5" />
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7C3AED]/15 border border-[#7C3AED]/30 text-[#A78BFA]">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
            {this.props.scope === 'admin'
              ? 'Unable to load this Admin section'
              : 'Something went wrong loading this view'}
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-white/70 leading-relaxed break-words">
            {message}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] px-4 py-2.5 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Try Again
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              Reload Page
            </button>
            {this.props.scope !== 'app' && (
              <button
                type="button"
                onClick={this.handleGoHome}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <Home className="h-3.5 w-3.5" />
                Home
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
