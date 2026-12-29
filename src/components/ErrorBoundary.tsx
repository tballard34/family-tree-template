import { Component, type ReactNode } from "react";

/** Shown instead of a blank page when something breaks, such as the family data not arriving. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center p-4">
        <div role="alert" className="w-full max-w-md rounded-3xl bg-surface p-8 text-center shadow-panel">
          <h1 className="font-serif text-[28px]/[1.15]">The page didn’t load</h1>
          <p className="mt-2 text-foreground-secondary">
            This is usually a weak connection. Check yours, then try again.
          </p>
          <button
            className="mt-6 h-11 rounded-full bg-primary px-6 text-primary-foreground hover:opacity-90"
            onClick={() => location.reload()}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }
}
