import React from 'react';
import { RotateCcw } from 'lucide-react';
import { MonogramS } from './MonogramS';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Sijill ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#020203] p-6 text-center text-[#E8E6E1]">
          <MonogramS size={48} className="mb-4" />
          <h1 className="font-display text-lg font-semibold">حدث خطأ غير متوقع · Something went wrong</h1>
          <p className="mt-2 max-w-sm text-xs text-[#848791]">
            بياناتك محفوظة بأمان داخل جهازك. اضغط لإعادة تحميل الصفحة.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#E8E6E1] px-4 py-2 text-xs font-semibold text-[#020203] hover:bg-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>إعادة التحميل</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
