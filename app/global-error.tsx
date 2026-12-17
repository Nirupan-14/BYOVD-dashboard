"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body style={{ background: "#0B1220", color: "#E6EDF7", fontFamily: "ui-sans-serif, system-ui", padding: 24 }}>
        <div style={{ maxWidth: 900, margin: "40px auto", border: "1px solid rgba(239,68,68,.35)", background: "rgba(239,68,68,.08)", borderRadius: 8, padding: 24 }}>
          <h2 style={{ margin: 0, fontSize: 20 }}>Application error</h2>
          <p style={{ marginTop: 12, color: "#FCA5A5" }}>
            The dashboard hit an unrecoverable UI error. This message is shown instead of a blank screen.
          </p>
          <pre style={{ marginTop: 12, whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 12, color: "#FECACA" }}>
            {error?.message || "Unknown error"}
          </pre>
          <button
            onClick={reset}
            style={{ marginTop: 16, padding: "8px 12px", borderRadius: 6, border: "1px solid rgba(248,113,113,.4)", background: "transparent", color: "#FEE2E2", cursor: "pointer" }}
          >
            Reload UI
          </button>
        </div>
      </body>
    </html>
  );
}
