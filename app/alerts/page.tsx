"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Bell, CheckCircle2, Filter, RefreshCw, ShieldAlert } from "lucide-react";
import { api } from "@/lib/api";
import type { AlertRecord, AlertSummaryResponse } from "@/lib/types";
import { PageHeader } from "@/components/dashboard/page-header";
import { useDashboardSnapshotRefresh } from "@/components/dashboard/snapshot-watcher";
import { StatCard } from "@/components/dashboard/stat-card";
import { ErrorState, LoadingState } from "@/components/dashboard/states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";

function sevTone(sev?: string) { const s = (sev||"").toLowerCase(); return s==="critical"||s==="high" ? "red" : s==="medium" ? "yellow" : s==="low" ? "blue" : "gray"; }
function statusTone(s?: string) { const v=(s||"").toLowerCase(); return v==="open"?"red":v==="acknowledged"?"yellow":v==="resolved"?"green":"gray"; }

export default function AlertsPage() {
  const [summary, setSummary] = useState<AlertSummaryResponse | null>(null);
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [selected, setSelected] = useState<AlertRecord | null>(null);
  const [history, setHistory] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [severity, setSeverity] = useState(""); const [category, setCategory] = useState(""); const [status, setStatus] = useState("");
  const [q, setQ] = useState(""); const [page, setPage] = useState(1); const [total, setTotal] = useState(0); const [totalPages, setTotalPages] = useState(1);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const params: Record<string, string|number|undefined> = { page, page_size: 20 };
      if (severity) params.severity = severity;
      if (category) params.category = category;
      if (status) params.status = status;
      const qv = q.trim();
      if (qv) { if (/^CVE-\d{4}-\d+/i.test(qv)) params.cve = qv.toUpperCase(); else params.q = qv; }
      const [s, list, h] = await Promise.all([api.alertSummary(), api.alerts(params), api.alertHistory(50)]);
      setSummary(s); setAlerts(list.items || []); setTotal(list.total); setTotalPages(list.total_pages || 1); setHistory(h.items || []);
      setSelected((prev) => { if (prev) { const found = (list.items||[]).find(a=>a.alert_id===prev.alert_id); if (found) return found; } return (list.items||[])[0] || null; });
    } catch (e: any) { setErr(e.message || "Failed to load alerts"); }
    finally { setLoading(false); }
  }, [severity, category, status, q, page]);

  useEffect(() => { load(); }, [load]);
  useDashboardSnapshotRefresh(load);

  const onAction = async (kind: "ack"|"resolve") => {
    if (!selected || busy) return;
    setBusy(kind); setActionErr(null); setActionMsg(null);
    try {
      const note = kind === "ack" ? "Acknowledged from dashboard" : "Resolved from dashboard";
      const res = kind === "ack" ? await api.alertAcknowledge(selected.alert_id, note) : await api.alertResolve(selected.alert_id, note);
      setActionMsg(`Alert ${res.alert_id} ${kind === "ack" ? "acknowledged" : "resolved"}.`);
      await load();
    } catch (e: any) { setActionErr(e.message || "Action failed"); }
    finally { setBusy(null); }
  };

  const categories = useMemo(() => Object.keys(summary?.by_category || {}).sort(), [summary]);

  return (
    <div>
      <PageHeader title="Alerts & Notifications" description="Evidence-based alerts generated from completed monitoring scans and real scan comparisons. Read-only; no driver actions are taken."
        actions={<button onClick={load} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-border bg-card hover:bg-white/5 text-sm"><RefreshCw className={`h-4 w-4 ${loading?"animate-spin":""}`} />Refresh</button>} />
      {actionMsg && <div className="mb-4 rounded-md border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-100">{actionMsg}</div>}
      {actionErr && <div className="mb-4 rounded-md border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-200">{actionErr}</div>}
      {err && <ErrorState message={err} onRetry={load} />}
      {loading && !summary && <LoadingState label="Loading alerts..." />}

      {summary && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard title="Critical/High Open" value={summary.critical_high_open} icon={ShieldAlert} tone={summary.critical_high_open>0?"red":"green"} subtitle="Needs analyst review" />
            <StatCard title="Total Alerts" value={summary.total} icon={Bell} tone="blue" subtitle="All stored alert records" />
            <StatCard title="Unread" value={summary.unread ?? (summary.by_status?.open || 0)} icon={AlertTriangle} tone={(summary.unread ?? 0)>0?"yellow":"green"} subtitle={`Open: ${summary.by_status?.open || 0} · dashboard indicator active`} />
            <StatCard title="Resolved" value={summary.by_status?.resolved || 0} icon={CheckCircle2} tone="green" subtitle="Marked resolved (can reopen if detected again)" />
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between gap-4"><div><CardTitle>Filters</CardTitle><p className="text-xs text-muted mt-1">Filter by severity, category, status, driver name, or CVE.</p></div><Filter className="h-4 w-4 text-muted" /></CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-5 gap-3">
              <select value={severity} onChange={e=>{setSeverity(e.target.value); setPage(1);}} className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm"><option value="">All severities</option><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select>
              <select value={category} onChange={e=>{setCategory(e.target.value); setPage(1);}} className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm"><option value="">All categories</option>{categories.map(c=><option key={c} value={c}>{c}</option>)}</select>
              <select value={status} onChange={e=>{setStatus(e.target.value); setPage(1);}} className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm"><option value="">All statuses</option><option value="open">Open</option><option value="acknowledged">Acknowledged</option><option value="resolved">Resolved</option></select>
              <input value={q} onChange={e=>{setQ(e.target.value); setPage(1);}} placeholder="Search driver, SHA256, CVE or alert type..." className="md:col-span-2 rounded-md border border-border bg-bg2 px-3 py-2 text-sm outline-none focus:border-primary/50" />
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Card className="min-w-0">
              <CardHeader><CardTitle>Recent Alerts</CardTitle></CardHeader>
              <CardContent>
                {alerts.length === 0 ? <p className="text-sm text-muted">No alerts found for current filters.</p> : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead className="text-muted"><tr className="border-b border-border"><th className="text-left py-2 pr-3">Severity</th><th className="text-left py-2 pr-3">Alert</th><th className="text-left py-2 pr-3">Driver/CVE</th><th className="text-left py-2 pr-3">Status</th><th className="text-left py-2">Detected</th></tr></thead>
                      <tbody className="divide-y divide-border/60">
                        {alerts.map(a => (
                          <tr key={a.alert_id} className={`cursor-pointer ${selected?.alert_id===a.alert_id?"bg-primary/5":""}`} onClick={()=>setSelected(a)}>
                            <td className="py-2 pr-3"><Badge tone={sevTone(a.severity) as any}>{a.severity}</Badge></td>
                            <td className="py-2 pr-3 text-slate-200 min-w-[220px]"><div className="font-medium">{a.title}</div><div className="text-[11px] text-muted">{a.category}</div></td>
                            <td className="py-2 pr-3 text-muted whitespace-nowrap"><div>{a.driver_name || "—"}</div><div className="text-[11px] font-mono">{a.cve_id || (a.sha256 ? `${a.sha256.slice(0,12)}...` : "")}</div></td>
                            <td className="py-2 pr-3"><Badge tone={statusTone(a.status) as any}>{a.status}</Badge></td>
                            <td className="py-2 text-muted whitespace-nowrap">{formatDate(a.last_detected_at || a.detected_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="flex items-center justify-between mt-3 text-xs text-muted">
                      <span>{total} alerts</span>
                      <div className="flex items-center gap-2">
                        <button disabled={page<=1} onClick={()=>setPage(p=>Math.max(1,p-1))} className="px-2 py-1 border border-border rounded disabled:opacity-50">Prev</button>
                        <span>{page}/{totalPages}</span>
                        <button disabled={page>=totalPages} onClick={()=>setPage(p=>p+1)} className="px-2 py-1 border border-border rounded disabled:opacity-50">Next</button>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="flex-row items-center justify-between gap-4"><div><CardTitle>Alert Detail</CardTitle><p className="text-xs text-muted mt-1">Evidence and review actions for the selected alert.</p></div>{selected && <Badge tone={sevTone(selected.severity) as any}>{selected.severity}</Badge>}</CardHeader>
              <CardContent>
                {!selected ? <p className="text-sm text-muted">Select an alert to view details.</p> : (
                  <div className="space-y-3 text-sm">
                    <div className="font-medium text-slate-100">{selected.title}</div>
                    <div className="text-muted">{selected.explanation}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div><span className="text-muted">Alert ID: </span><span className="font-mono text-slate-300 break-all">{selected.alert_id}</span></div>
                      <div><span className="text-muted">Category: </span><span className="text-slate-300">{selected.category}</span></div>
                      <div><span className="text-muted">Driver: </span><span className="text-slate-300 break-all">{selected.driver_name || "—"}</span></div>
                      <div><span className="text-muted">SHA256: </span><span className="font-mono text-slate-300 break-all">{selected.sha256 || "—"}</span></div>
                      <div><span className="text-muted">CVE: </span><span className="text-slate-300">{selected.cve_id || "—"}</span></div>
                      <div><span className="text-muted">State: </span><span className="text-slate-300">{selected.state} / {selected.status}</span></div>
                      <div><span className="text-muted">Source run: </span><span className="font-mono text-slate-300 break-all">{selected.source_run_id || selected.target_run_id || "—"}</span></div>
                      <div><span className="text-muted">Inventory scan: </span><span className="font-mono text-slate-300 break-all">{selected.inventory_scan_id || selected.target_run_id || "—"}</span></div>
                      <div><span className="text-muted">Device: </span><span className="font-mono text-slate-300 break-all">{selected.device_id || "—"}</span></div>
                      <div><span className="text-muted">Base/Target: </span><span className="font-mono text-slate-300 break-all">{selected.base_run_id || "—"} → {selected.target_run_id || "—"}</span></div>
                      <div><span className="text-muted">Source file: </span><span className="text-slate-300 break-all">{selected.source_file || "—"}</span></div>
                      <div><span className="text-muted">Occurrences: </span><span className="text-slate-300">{selected.occurrence_count}</span></div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button disabled={!!busy || selected.status==="acknowledged"} onClick={()=>onAction("ack")} className="px-3 py-2 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-100 text-sm disabled:opacity-50">Acknowledge</button>
                      <button disabled={!!busy || selected.status==="resolved"} onClick={()=>onAction("resolve")} className="px-3 py-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-100 text-sm disabled:opacity-50">Resolve</button>
                      <Link href="/monitoring" className="px-3 py-2 rounded-md border border-border bg-card hover:bg-white/5 text-sm">Open Monitoring / Comparison</Link>
                    </div>
                    <div className="border border-border rounded-md overflow-hidden">
                      <div className="px-3 py-2 text-xs text-muted border-b border-border bg-white/[0.02]">Evidence</div>
                      <pre className="p-3 text-[11px] overflow-auto max-h-52 text-slate-300 whitespace-pre-wrap break-words">{JSON.stringify(selected.evidence || [], null, 2)}</pre>
                    </div>
                    <div className="border border-border rounded-md overflow-hidden">
                      <div className="px-3 py-2 text-xs text-muted border-b border-border bg-white/[0.02]">Alert history</div>
                      <div className="max-h-40 overflow-auto text-xs">
                        {(selected.history || []).slice().reverse().map((h:any,i:number)=>(
                          <div key={i} className="px-3 py-2 border-b border-border/50 last:border-b-0"><span className="text-muted">{formatDate(h.at)}</span> <span className="text-slate-300">{h.event}</span> <span className="text-muted">— {h.message}</span></div>
                        ))}
                        {(!selected.history || selected.history.length===0) && <div className="px-3 py-2 text-muted">No history.</div>}
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Global Alert History</CardTitle></CardHeader>
            <CardContent>
              {history.length === 0 ? <p className="text-sm text-muted">No alert history yet.</p> : (
                <div className="overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="min-w-full text-xs">
                    <thead className="text-muted sticky top-0 bg-[#111a2a]"><tr className="border-b border-border"><th className="text-left py-2 pr-3">Time</th><th className="text-left py-2 pr-3">Event</th><th className="text-left py-2 pr-3">Severity</th><th className="text-left py-2 pr-3">Alert</th><th className="text-left py-2">Message</th></tr></thead>
                    <tbody className="divide-y divide-border/60">
                      {history.map((h:any, i:number) => (
                        <tr key={i}>
                          <td className="py-2 pr-3 text-muted whitespace-nowrap">{formatDate(String(h.at||""))}</td>
                          <td className="py-2 pr-3 text-slate-300">{String(h.event||"")}</td>
                          <td className="py-2 pr-3"><Badge tone={sevTone(String(h.severity||"")) as any}>{String(h.severity||"—")}</Badge></td>
                          <td className="py-2 pr-3 font-mono text-muted whitespace-nowrap">{String(h.alert_id||"")}</td>
                          <td className="py-2 text-muted min-w-[260px] break-words">{String(h.message||"")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
