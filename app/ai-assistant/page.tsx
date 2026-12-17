"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/dashboard/page-header";
import { Card, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { api, type AIResponse, type AIStatus } from "@/lib/api";
import { Send, Search, FileText, AlertTriangle, Loader2, ShieldCheck } from "lucide-react";

type Msg = { role: "user" | "assistant"; content: string; meta?: AIResponse; error?: boolean };

function fmt(v: unknown): string {
  if (v === null || v === undefined) return "n/a";
  const s = String(v).trim();
  return s === "" ? "n/a" : s;
}

const SUGGESTIONS = [
  "Summarise my current driver inventory.",
  "Which drivers require investigation?",
  "Explain the AppleSSD CVE evidence.",
  "Show drivers with missing SHA256 hashes.",
  "Explain the Microsoft blocklist results.",
  "Summarise the latest completed monitoring scan.",
  "Explain the difference between NVD candidates and driver-level evidence.",
];

export default function AIAssistantPage() {
  const [status, setStatus] = useState<AIStatus | null>(null);
  const [statusErr, setStatusErr] = useState("");
  const [question, setQuestion] = useState("");
  const [driver, setDriver] = useState("");
  const [cveId, setCveId] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);

  const loadStatus = useCallback(async () => {
    setStatusErr("");
    try {
      setStatus(await api.aiStatus());
    } catch (e) {
      setStatusErr(e instanceof Error ? e.message : "Could not load AI provider status.");
      setStatus(null);
    }
  }, []);

  useEffect(() => { void loadStatus(); }, [loadStatus]);

  const lastAssistant = useMemo(() => [...messages].reverse().find((m) => m.role === "assistant" && m.meta)?.meta || null, [messages]);

  async function run(action: "chat" | "investigate" | "report") {
    const q = question.trim();
    if (action === "chat" && !q) return;
    if ((action === "investigate" || action === "report") && !q && !driver.trim() && !cveId.trim()) {
      setMessages((m) => [...m, { role: "assistant", content: "Provide a question, driver name/SHA256, or CVE ID.", error: true }]);
      return;
    }
    const userText = action === "chat" ? q : action === "investigate"
      ? `Investigate driver: ${driver || "(from question)"}${q ? `\nQuestion: ${q}` : ""}`
      : `Generate report (${driver || cveId || "selected target"})${q ? `\nNotes: ${q}` : ""}`;
    const history = messages.slice(-8).map((m) => ({ role: m.role, content: m.content.slice(0, 1200) }));
    setMessages((m) => [...m, { role: "user", content: userText }]);
    setLoading(true);
    try {
      const body = { question: q || userText, driver: driver.trim() || undefined, cve_id: cveId.trim() || undefined, sha256: undefined as string | undefined, history };
      // allow SHA256 pasted into driver field
      if (body.driver && /^[a-fA-F0-9]{64}$/.test(body.driver)) { body.sha256 = body.driver; body.driver = undefined; }
      const resp = action === "chat"
        ? await api.aiChat({ question: q, driver: body.driver, sha256: body.sha256, cve_id: body.cve_id, history })
        : action === "investigate"
          ? await api.aiInvestigate({ driver: body.driver, sha256: body.sha256, cve_id: body.cve_id, question: q || undefined, history })
          : await api.aiReport({ driver: body.driver, sha256: body.sha256, cve_id: body.cve_id, report_type: "driver_investigation", history, question: q || undefined });
      setMessages((m) => [...m, { role: "assistant", content: resp.answer, meta: resp }]);
      if (resp.driver?.Name && !driver) setDriver(String(resp.driver.Name));
      setQuestion(""); // clear after successful AI response; history remains visible
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "AI request failed";
      setMessages((m) => [...m, { role: "assistant", content: msg, error: true }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <PageHeader title="AI Research Assistant" description="Evidence-grounded defensive analysis using local BYOVD CSV data and the backend-configured AI provider. Read-only. Human review required." />

      <div className="mb-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={status === null ? "yellow" : status.enabled ? "green" : "red"}>{status === null ? "Checking provider" : status.enabled ? "Provider Ready" : "Provider Not Ready"}</Badge>
            <span className="text-xs text-muted">Provider: <span className="text-text">{status?.provider || "unknown"}</span></span>
            <span className="text-xs text-muted">Model: <span className="text-text">{status?.model || "unknown"}</span></span>
            <span className="text-xs text-muted">Grounding: <span className="text-text">Local CSV evidence (SHA256-first)</span></span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <p className={`text-xs ${statusErr ? "text-red-300" : "text-muted"}`}>{status?.message || statusErr || "Checking AI provider status..."}</p>
            {statusErr && <button onClick={() => void loadStatus()} className="text-xs text-primary hover:underline">Retry status check</button>}
          </div>
          <div className="mt-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            Defensive use only. The assistant may be incomplete or wrong. It must not be used for exploitation, driver loading, or automatic remediation. Product-level CVE evidence does not prove a driver file is vulnerable. Human review required.
          </div>
        </Card>
        <Card>
          <CardTitle>Investigation Targets</CardTitle>
          <div className="space-y-2">
            <input value={driver} onChange={(e) => setDriver(e.target.value)} placeholder="Driver name or SHA256 (optional)" className="w-full rounded-md border border-border bg-panel px-3 py-2 text-sm text-text placeholder:text-muted" />
            <input value={cveId} onChange={(e) => setCveId(e.target.value)} placeholder="CVE ID (optional, e.g. CVE-2021-30675)" className="w-full rounded-md border border-border bg-panel px-3 py-2 text-sm text-text placeholder:text-muted" />
            <div className="flex gap-2">
              <button onClick={() => run("investigate")} disabled={loading} className="inline-flex items-center gap-2 rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-primary hover:bg-primary/20 disabled:opacity-50"><Search className="h-3.5 w-3.5" />Investigate</button>
              <button onClick={() => run("report")} disabled={loading} className="inline-flex items-center gap-2 rounded-md border border-border bg-white/5 px-3 py-2 text-xs text-text hover:bg-white/10 disabled:opacity-50"><FileText className="h-3.5 w-3.5" />Generate Report</button>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardTitle>Chat</CardTitle>
          <div className="mb-3 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => setQuestion(s)} className="rounded-full border border-border bg-white/5 px-2.5 py-1 text-[11px] text-muted hover:text-text">{s}</button>
            ))}
          </div>
          <div className="h-[420px] overflow-auto rounded-md border border-border bg-black/20 p-3 space-y-3">
            {messages.length === 0 && (
              <div className="flex h-full items-center justify-center text-sm text-muted">
                Ask about a driver, CVE, blocklist result, or risk decision. Responses are grounded in local evidence.
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={`rounded-md px-3 py-2 text-sm ${m.role === "user" ? "ml-8 bg-primary/10 border border-primary/20 text-text" : m.error ? "mr-8 bg-red-500/10 border border-red-500/30 text-red-200" : "mr-8 bg-white/5 border border-border text-text"}`}>
                <div className="mb-1 text-[10px] uppercase tracking-wide text-muted">{m.role === "user" ? "You" : "AI Assistant"}</div>
                <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>
                {m.meta && (
                  <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-muted">
                    <span>model: {m.meta.model}</span>
                    <span>mode: {m.meta.mode}</span>
                    <span>citations: {m.meta.citations?.length || 0}</span>
                    <span>evidence: {m.meta.evidence?.length || 0}</span>
                    <span>{m.meta.grounded ? "Evidence retrieved" : "General response"}</span>
                    {m.meta.human_review_required && <span className="rounded border border-amber-500/30 px-1.5 text-amber-300">Human review required</span>}
                  </div>
                )}
              </div>
            ))}
            {loading && <div role="status" className="mr-8 flex items-center gap-2 rounded-md border border-border bg-white/5 px-3 py-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" />Retrieving evidence and querying the configured provider...</div>}
          </div>
          <div className="mt-3 flex gap-2">
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (!loading && question.trim()) void run("chat");
                }
              }}
              placeholder="Ask a defensive research question... (Enter to send, Shift+Enter for new line)"
              rows={3}
              className="min-h-[72px] flex-1 rounded-md border border-border bg-panel px-3 py-2 text-sm text-text placeholder:text-muted"
            />
            <button onClick={() => run("chat")} disabled={loading || !question.trim()} className="inline-flex h-[72px] w-[88px] flex-col items-center justify-center gap-1 rounded-md bg-primary px-3 py-2 text-xs font-medium text-white hover:bg-primary/90 disabled:opacity-50"><Send className="h-4 w-4" />Send</button>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardTitle>Response Safety</CardTitle>
            <div className="space-y-2 text-xs text-muted">
              <div className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 text-green-400" /><span>Grounded on retrieved CSV evidence only.</span></div>
              <div className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 text-green-400" /><span>No driver execution, loading, exploitation, or system modification.</span></div>
              <div className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 text-amber-400" /><span>Human review required before any conclusion.</span></div>
              <div className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 text-amber-400" /><span>No-match does not mean safe. Product-level CVE does not prove driver-file vulnerability.</span></div>
            </div>
          </Card>

          <Card>
            <CardTitle>Driver / Risk Context</CardTitle>
            {!lastAssistant ? <p className="text-xs text-muted">No AI response yet.</p> : (
              <div className="space-y-2 text-xs">
                <div><span className="text-muted">Driver: </span><span className="text-text">{String(lastAssistant.driver?.Name || "n/a")}</span></div>
                <div><span className="text-muted">SHA256: </span><span className="font-mono text-[10px] text-text break-all">{String(lastAssistant.driver?.SHA256 || lastAssistant.risk?.SHA256 || "n/a")}</span></div>
                <div><span className="text-muted">Risk: </span><span className="text-text">{String(lastAssistant.risk?.RiskCategory || "n/a")}</span></div>
                <div><span className="text-muted">ConfirmedVulnerable: </span><span className="text-text">{String(lastAssistant.risk?.ConfirmedVulnerable ?? "n/a")}</span></div>
                <div><span className="text-muted">HumanReviewRequired: </span><span className="text-text">{String(lastAssistant.risk?.HumanReviewRequired ?? "YES")}</span></div>
                <div><span className="text-muted">Blocklist: </span><span className="text-text">{String(lastAssistant.blocklist?.AnalysisStatus || lastAssistant.risk?.BlocklistAssessment || "n/a")}</span></div>
              </div>
            )}
          </Card>

          <Card>
            <CardTitle>CVE Context</CardTitle>
            {!lastAssistant || (lastAssistant.cves || []).length === 0 ? <p className="text-xs text-muted">No CVE records in the last response.</p> : (
              <div className="space-y-2">
                {(lastAssistant.cves || []).slice(0, 6).map((c, i) => (
                  <div key={i} className="rounded border border-border p-2 text-xs">
                    <div className="font-medium text-text">{String(c.CVE_ID || "")}</div>
                    <div className="text-muted">Severity: {fmt(c.Severity ?? c.NVD_Severity)}</div>
                    <div className="text-muted">ConfirmedVulnerable: {fmt(c.ConfirmedVulnerable)}</div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardTitle>Evidence Used</CardTitle>
          {!lastAssistant || (lastAssistant.evidence || []).length === 0 ? <p className="text-xs text-muted">Evidence from the latest AI response will appear here.</p> : (
            <div className="space-y-2 max-h-[360px] overflow-auto">
              {lastAssistant.evidence.map((e, i) => (
                <details key={i} className="rounded-md border border-border bg-black/10 p-2">
                  <summary className="cursor-pointer text-xs text-text"><span className="text-muted">[{e.source_file || e.source}]</span> {e.label}</summary>
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted">
                    {e.driver_name && <span>Driver: {e.driver_name}</span>}
                    {e.sha256 && <span className="font-mono">SHA256: {e.sha256}</span>}
                    {e.cve_id && <span>CVE: {e.cve_id}</span>}
                    {e.assessment_status && <span>Assessment: {e.assessment_status}</span>}
                    {e.source_last_modified && <span>Source modified: {e.source_last_modified}</span>}
                    {e.human_review_required && <span className="text-amber-300">Human review</span>}
                  </div>
                  {(e.evidence_limitation || []).map((limitation, j) => <p key={j} className="mt-1 text-[10px] text-amber-300">{limitation}</p>)}
                  <pre className="mt-2 overflow-auto whitespace-pre-wrap text-[10px] text-muted">{JSON.stringify(e.record, null, 2)}</pre>
                </details>
              ))}
            </div>
          )}
        </Card>
        <Card>
          <CardTitle>Citations / Limitations</CardTitle>
          {!lastAssistant ? <p className="text-xs text-muted">No response yet.</p> : (
            <div className="space-y-3">
              <div>
                <div className="mb-1 text-xs font-medium text-text">Citations</div>
                <div className="space-y-1 max-h-[160px] overflow-auto">
                  {(lastAssistant.citations || []).length === 0 ? <p className="text-xs text-muted">No citations.</p> : lastAssistant.citations.map((c, i) => (
                    <div key={i} className="text-[11px] text-muted"><span className="text-text">{c.source}</span> — {c.ref}{c.note ? ` (${c.note})` : ""}</div>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1 text-xs font-medium text-text">Limitations / Warnings</div>
                <div className="space-y-1">
                  {(lastAssistant.limitations || []).map((l, i) => <div key={`l-${i}`} className="text-[11px] text-muted">• {l}</div>)}
                  {(lastAssistant.warnings || []).map((w, i) => <div key={`w-${i}`} className="text-[11px] text-amber-300">• {w}</div>)}
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
