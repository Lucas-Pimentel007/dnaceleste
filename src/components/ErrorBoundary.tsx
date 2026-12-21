import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[DNA Celeste] Unexpected render error:', error, info.componentStack);
  }

  private handleReload = () => {
    try {
      localStorage.removeItem('dna_celeste_session');
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-[100dvh] w-full flex flex-col items-center justify-center bg-[#061126] text-slate-100 px-6 text-center">
        <p className="text-xs font-bold tracking-[0.22em] text-[#f0c75e] mb-2">
          DNA CELESTE
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white leading-tight">
          Algo salió mal al cargar la página
        </h1>
        <p className="mt-3 text-sm text-slate-300 max-w-sm leading-relaxed">
          Toca el botón de abajo para recargar tu experiencia desde el inicio.
        </p>
        <button
          type="button"
          onClick={this.handleReload}
          className="mt-6 min-h-[50px] px-7 rounded-xl bg-gradient-to-r from-[#d4a43a] to-[#f0c75e] text-[#061126] font-extrabold text-sm tracking-wide shadow-lg hover:brightness-105 active:scale-[0.99] transition cursor-pointer"
        >
          RECARGAR PÁGINA
        </button>
      </div>
    );
  }
}
