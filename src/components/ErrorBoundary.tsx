import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected error' };
  }

  private handleOpenTestMode = () => {
    try {
      localStorage.setItem('someone_test_mode_v1', 'true');
      localStorage.setItem('someone_local_test_session_v1', 'true');
    } catch {
      // ignore storage errors
    }
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      let friendly = 'Connection refreshed. Tap below to reopen Home, Private Chat, and Group Chat.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly = 'Your session permissions need a refresh. Tap below to continue safely.';
      }
      return (
        <div className="min-h-screen bg-[#FAF9F7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E5E0D8] rounded-2xl p-6 space-y-4">
            <h1 className="text-xl font-semibold text-[#18181B]">Reconnecting SOMEONE</h1>
            <p className="text-sm text-[#52525B] leading-relaxed">{friendly}</p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={this.handleOpenTestMode}
                className="w-full min-h-[44px] rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold hover:bg-[#0C4A49] transition-colors"
              >
                Open Home & Test Mode
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full min-h-[44px] rounded-xl bg-[#F1EFEA] text-[#18181B] text-sm font-semibold hover:bg-[#E5E0D8] transition-colors"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
