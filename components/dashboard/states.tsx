import { AlertTriangle, Info, RefreshCw } from "lucide-react";

export function LoadingState({ label = "Loading data..." }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-muted py-12 justify-center">
      <RefreshCw className="h-4 w-4 animate-spin" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-5">
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-medium text-red-300">Unable to load data</p>
          <p className="text-sm text-red-200/80 mt-1">{message}</p>
          <p className="text-xs text-muted mt-2">Ensure the FastAPI backend is running and NEXT_PUBLIC_API_URL is configured.</p>
          {onRetry && <button onClick={onRetry} className="mt-3 text-xs px-3 py-1.5 rounded border border-red-400/30 text-red-200 hover:bg-red-500/10">Retry</button>}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-border bg-white/[0.02] p-8 text-center">
      <Info className="h-5 w-5 text-muted mx-auto" />
      <p className="mt-2 text-sm text-muted">{message}</p>
    </div>
  );
}
