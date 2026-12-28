import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let message = 'Kutilmagan xatolik yuz berdi. Sahifani yangilab ko‘ring.';
    if (error.message.includes('permission') || error.message.includes('PERMISSION_DENIED')) {
      message = 'Ma’lumotlarga kirish ruxsatida xatolik yuz berdi. Hisobingizga qayta kirib ko‘ring.';
    } else if (error.message.toLowerCase().includes('quota exceeded')) {
      message = 'Kunlik ma’lumotlar bazasi limiti tugadi. Limit ertaga (Tinch okeani vaqti bilan yarim tunda) yangilanadi.';
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 ft-canvas">
          <div className="w-full max-w-md ft-surface rounded-2xl p-6 text-center space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
              Xatolik yuz berdi
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl ft-btn-primary text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              Sahifani yangilash
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
