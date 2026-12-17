import { RefreshCw } from "lucide-react";

export interface RefreshFeedback {
  type: "success" | "error";
  message: string;
}

export function RefreshControl({
  label,
  busy,
  onRefresh,
  feedback,
}: {
  label: string;
  busy: boolean;
  onRefresh: () => void;
  feedback?: RefreshFeedback | null;
}) {
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={onRefresh}
        disabled={busy}
        aria-busy={busy}
        className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
        {busy ? "Refreshing…" : label}
      </button>
      {feedback && (
        <span
          role={feedback.type === "error" ? "alert" : "status"}
          className={`max-w-64 text-xs ${feedback.type === "error" ? "text-red-300" : "text-emerald-300"}`}
        >
          {feedback.message}
        </span>
      )}
    </div>
  );
}
