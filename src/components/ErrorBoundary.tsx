import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Error inesperado' };
  }

  componentDidCatch(error: Error) {
    console.error('Application error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#18181E] p-6 text-white">
          <div className="w-full max-w-md rounded-xl border border-[#3a3a45] bg-[#252531] p-6 text-center shadow-2xl">
            <h2 className="text-lg font-bold text-[#e4372e]">Ocurrió un error</h2>
            <p className="mt-2 break-words text-sm text-[#b7b5bb]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 cursor-pointer rounded-md bg-[#e4372e] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#cf2f27]"
            >
              Recargar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
