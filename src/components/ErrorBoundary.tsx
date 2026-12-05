import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isPermissionError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isPermissionError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error?.message || 'Ocurrió un error inesperado.';
    let isPermissionError = false;

    try {
      const parsed = JSON.parse(message);
      if (parsed && typeof parsed.error === 'string') {
        message = parsed.error;
        if (
          parsed.error.toLowerCase().includes('permission') ||
          parsed.error.toLowerCase().includes('insufficient')
        ) {
          isPermissionError = true;
        }
      }
    } catch {
      if (message.toLowerCase().includes('permission')) {
        isPermissionError = true;
      }
    }

    return {
      hasError: true,
      message,
      isPermissionError,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Everest ErrorBoundary:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#071120] p-6 text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0B172A] p-6 text-center shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 text-[#EAB308]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-serif-display text-xl font-semibold text-white">
            {this.state.isPermissionError
              ? 'Permiso de administrador requerido'
              : 'No se pudo completar la operación'}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            {this.state.isPermissionError
              ? 'Esta acción requiere iniciar sesión con la cuenta de administrador autorizada en Firebase (qr-fotos-eventos-90507).'
              : this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#EAB308] px-4 py-2 text-xs font-semibold text-[#071224] hover:bg-[#F3C63F] transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Recargar estudio
          </button>
        </div>
      </div>
    );
  }
}
