import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps { children: ReactNode; title?: string; fallback?: ReactNode; resetKey?: string }
interface ErrorBoundaryState { error: Error | null }

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo): void { console.error("E-LPG Rayhan render recovery", error, info.componentStack); }
  componentDidUpdate(prevProps: ErrorBoundaryProps): void { if (prevProps.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  reset = (): void => this.setState({ error: null });

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback) return this.props.fallback;
    return (
      <section className="card mx-auto my-8 max-w-xl p-6 text-center" role="alert">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-safety/10 text-safety">!</div>
        <h2 className="text-lg font-bold text-slate-950">{this.props.title ?? "Bagian ini perlu dipulihkan"}</h2>
        <p className="mt-2 text-sm text-slate-500">Data tetap aman. Coba muat ulang tampilan ini.</p>
        <button type="button" onClick={this.reset} className="btn-primary mt-4">Muat ulang</button>
      </section>
    );
  }
}
