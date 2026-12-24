import React from 'react';
import { formatFriendlyErrorMessage } from '../firebase';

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
    return {
      hasError: true,
      message: formatFriendlyErrorMessage(
        error,
        'An unexpected application error occurred.'
      ),
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAF7] text-[#14281D] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#DCE3DA] rounded-2xl p-6">
            <h1 className="font-display text-2xl font-bold text-[#14281D]">
              Unable to complete request
            </h1>
            <p className="mt-2 text-sm text-[#4B5B51] leading-relaxed">
              HarvestLine encountered an issue while syncing data. Your offline queue and order drafts remain safe on this device.
            </p>
            <p className="mt-3 font-mono text-xs bg-[#F1F5EF] text-[#35473D] p-3 rounded-lg break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1B6B3A] text-white text-sm font-semibold hover:bg-[#14532D] transition-colors"
            >
              Reload Marketplace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
