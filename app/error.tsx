"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard route error:", error);
  }, [error]);

  return (
    <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-6">
      <h2 className="text-lg font-semibold text-red-200">Dashboard error</h2>
      <p className="mt-2 text-sm text-red-100/90">
        A page error occurred. The rest of the dashboard remains available.
      </p>
      <pre className="mt-3 whitespace-pre-wrap break-words text-xs text-red-100/80">
        {error.message || "Unknown error"}
      </pre>
      <button
        onClick={reset}
        className="mt-4 rounded-md border border-red-400/30 px-3 py-2 text-sm text-red-100 hover:bg-red-500/10"
      >
        Try again
      </button>
    </div>
  );
}
