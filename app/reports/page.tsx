"use client";
import { useEffect, useState } from "react";
import { api, type GeneratedReport, type ReportRequest, type ReportType } from "@/lib/api";
import type { DataStatusResponse } from "@/lib/types";
import { PageHeader } from "@/components/dashboard/page-header";
import { useDashboardSnapshotRefresh } from "@/components/dashboard/snapshot-watcher";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Download, RefreshCw, FileSpreadsheet, AlertTriangle, FileText, Loader2, ShieldCheck } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { sourceHealthPresentation } from "@/lib/source-health";

const exports = [
  { key: "drivers", title: "Driver Inventory", desc: "Enriched driver inventory (discovery + metadata)." },
  { key: "blocklist", title: "Blocklist Analysis", desc: "Microsoft vulnerable driver blocklist SHA256 comparison results." },
  { key: "cves", title: "CVE Analysis", desc: "NVD/CVE applicability and validation records (keyword matches require review)." },
  { key: "risk", title: "Risk Assessment", desc: "Evidence-based research prioritisation scores and reasons." },
  { key: "evidence", title: "Driver-Level Evidence", desc: "Driver-to-CVE evidence verification records." },
];

const reportTypes: { id: ReportType; title: string; description: string; requiresDriver?: boolean }[] = [
  { id: "executive_summary", title: "Executive Summary", description: "Cross-source research overview, dataset coverage, discrepancies, and limitations." },
  { id: "driver_inventory", title: "Driver Inventory Report", description: "Driver identity, version, company, signature, and file metadata." },
  { id: "microsoft_blocklist", title: "Microsoft Blocklist Analysis", description: "Hash-based policy matches and unmatched or unavailable hashes." },
  { id: "nvd_cve_analysis", title: "NVD CVE Analysis", description: "NVD, validation, applicability, candidate-review, and evidence records." },
  { id: "driver_level_evidence", title: "Driver-Level Evidence Report", description: "CVE evidence verification and driver-level applicability assessments." },
  { id: "risk_assessment", title: "Risk Assessment Report", description: "Research prioritisation fields and linked driver-level evidence." },
  { id: "monitoring_history", title: "Monitoring and Scan History", description: "Run manifests, stage outcomes, comparisons, and incomplete-run warnings." },
  { id: "alerts_notifications", title: "Alerts and Notifications Report", description: "Persisted alert records and comparison availability; no inferred alerts." },
  { id: "driver_investigation", title: "Individual Driver Investigation", description: "Evidence bundle by driver name or SHA256.", requiresDriver: true },
];

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "The request failed.";
}

export default function ReportsPage() {
  const [status, setStatus] = useState<DataStatusResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reportType, setReportType] = useState<ReportType>("executive_summary");
  const [driverIdentifier, setDriverIdentifier] = useState("");
  const [report, setReport] = useState<GeneratedReport | null>(null);
  const [generatedRequest, setGeneratedRequest] = useState<ReportRequest | null>(null);
  const [reportError, setReportError] = useState("");
  const [reportNotice, setReportNotice] = useState("");
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState<"csv" | "json" | "pdf" | null>(null);
  const selectedType = reportTypes.find((item) => item.id === reportType);
  const request: ReportRequest = {
    report_type: reportType,
    ...(reportType === "driver_investigation" && driverIdentifier.trim() ? { driver_identifier: driverIdentifier.trim() } : {}),
  };
  const previewRecords = (report?.evidence || []).flatMap((dataset) => dataset.records || []);

  const load = async () => {
    setErr(null);
    try { setStatus(await api.dataStatus()); } catch (e: any) { setErr(e.message); }
  };
  useEffect(() => { load(); }, []);
  useDashboardSnapshotRefresh(load);

  const refresh = async () => {
    setBusy(true);
    try { await api.refresh(); setReport(null); setGeneratedRequest(null); await load(); } catch (e: unknown) { setErr(messageOf(e)); } finally { setBusy(false); }
  };

  const generate = async () => {
    setReportError("");
    setReportNotice("");
    if (reportType === "driver_investigation" && !driverIdentifier.trim()) {
      setReportError("Enter a driver name or SHA256 to generate an individual investigation.");
      return;
    }
    const submittedRequest = { ...request };
    setGenerating(true);
    try {
      const generated = await api.generateReport(submittedRequest);
      setReport(generated);
      setGeneratedRequest(submittedRequest);
      setReportNotice("Report generated from the currently selected evidence snapshot.");
    } catch (e: unknown) {
      setReportError(messageOf(e));
      setReport(null);
    } finally {
      setGenerating(false);
    }
  };

  const download = async (format: "csv" | "json" | "pdf") => {
    if (!generatedRequest) {
      setReportError("Generate a report preview before exporting.");
      return;
    }
    setReportError("");
    setReportNotice("");
    setExporting(format);
    try {
      const { blob, filename } = await api.exportGeneratedReport(generatedRequest, format);
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      setReportNotice(`${format.toUpperCase()} report downloaded.`);
    } catch (e: unknown) {
      setReportError(messageOf(e));
    } finally {
      setExporting(null);
    }
  };

  return (
    <div>
      <PageHeader title="Reports & Exports" description="Export analysis outputs and generate per-driver investigation reports. Reports are evidence-based research artifacts, not security certifications."
        actions={<button onClick={refresh} disabled={busy} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-border bg-card hover:bg-white/5 text-sm disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${busy?"animate-spin":""}`} />Reload CSV Data</button>} />

      <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs text-amber-100 mb-4 flex gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
        <div>
          <p className="font-medium">Defensive / evidence-only reporting</p>
          <p className="mt-1 text-amber-100/90">Reports include limitations and manual-review warnings. No claim is made that a driver is safe because no CVE/blocklist match was found. No exploitation, remediation, or driver control actions are performed.</p>
        </div>
      </div>

      {err && <div className="mb-4 rounded-md border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-200">{err}</div>}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 mb-6">
        <Card className="xl:col-span-1">
          <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-4 w-4 text-primary" />Generate Evidence Report</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label htmlFor="report-type" className="mb-1 block text-xs text-muted">Report type</label>
              <select id="report-type" value={reportType} onChange={(event) => {
                setReportType(event.target.value as ReportType);
                setReport(null);
                setGeneratedRequest(null);
                setReportError("");
                setReportNotice("");
              }} className="w-full rounded-md border border-border bg-panel px-3 py-2 text-sm text-text">
                {reportTypes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
              <p className="mt-2 text-xs text-muted">{selectedType?.description}</p>
            </div>
            {selectedType?.requiresDriver && (
              <div>
                <label htmlFor="driver-identifier" className="mb-1 block text-xs text-muted">Driver name or SHA256</label>
                <input id="driver-identifier" value={driverIdentifier} onChange={(event) => {
                  setDriverIdentifier(event.target.value);
                  setReport(null);
                  setGeneratedRequest(null);
                }} maxLength={256} placeholder="Example: driver.sys or 64-character SHA256" className="w-full rounded-md border border-border bg-panel px-3 py-2 text-sm text-text placeholder:text-muted" />
              </div>
            )}
            <button onClick={generate} disabled={generating || exporting !== null} className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50">
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              {generating ? "Generating report..." : "Generate Report"}
            </button>
            {report && (
              <div className="grid grid-cols-3 gap-2">
                {(["csv", "json", "pdf"] as const).map((format) => (
                  <button key={format} onClick={() => download(format)} disabled={exporting !== null || generating} className="inline-flex items-center justify-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-2 text-xs text-primary hover:bg-primary/15 disabled:opacity-50">
                    {exporting === format ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                    {format.toUpperCase()}
                  </button>
                ))}
              </div>
            )}
            {reportNotice && <p role="status" className="text-xs text-green-300">{reportNotice}</p>}
            {reportError && <p role="alert" className="rounded border border-red-500/30 bg-red-500/5 px-3 py-2 text-xs text-red-200">{reportError}</p>}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader><CardTitle>Report Preview</CardTitle></CardHeader>
          <CardContent>
            {!report ? (
              <p className="py-8 text-center text-sm text-muted">Choose a report type and generate a preview from available project evidence.</p>
            ) : (
              <div className="space-y-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-text">{report.metadata.title}</h2>
                    <Badge tone={report.human_review_required ? "yellow" : "green"}>{report.human_review_required ? "Human review required" : "Informational"}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted">Generated {formatDate(report.metadata.generated_at)} · Data source: {report.metadata.dashboard_data_source}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  {report.data_sources.map((source) => (
                    <div key={source.source} className="rounded-md border border-border bg-black/10 p-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[11px] text-text">{source.filename}</span>
                        <Badge tone={source.available ? "green" : "red"}>{source.available ? "Ready" : "Missing"}</Badge>
                      </div>
                      <p className="mt-1 text-[10px] text-muted">{source.row_count} rows · Modified {formatDate(source.last_modified)}</p>
                    </div>
                  ))}
                </div>
                {Object.keys(report.summary || {}).length > 0 && (
                  <details className="rounded-md border border-border bg-black/10 p-3">
                    <summary className="cursor-pointer text-xs font-medium text-text">Research summary metrics</summary>
                    <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
                      {Object.entries(report.summary).map(([key, value]) => <div key={key} className="text-[11px] text-muted">{key.replace(/_/g, " ")}: <span className="text-text">{value ?? "Unavailable"}</span></div>)}
                    </div>
                  </details>
                )}
                <div>
                  <h3 className="mb-2 text-xs font-medium text-text">Evidence preview ({previewRecords.length} records)</h3>
                  {previewRecords.length === 0 ? <p className="rounded border border-border px-3 py-4 text-xs text-muted">No evidence rows are available for this report. Source availability and warnings are shown below.</p> : (
                    <div className="max-h-[320px] overflow-auto rounded-md border border-border">
                      <table className="min-w-full text-xs">
                        <thead className="sticky top-0 bg-card text-muted"><tr className="border-b border-border"><th className="px-2 py-2 text-left">Source</th><th className="px-2 py-2 text-left">Driver / SHA256</th><th className="px-2 py-2 text-left">CVE</th><th className="px-2 py-2 text-left">Assessment</th><th className="px-2 py-2 text-left">Review</th></tr></thead>
                        <tbody className="divide-y divide-border/60">
                          {previewRecords.slice(0, 25).map((item, index) => (
                            <tr key={`${item.source_file}-${item.cve_id || ""}-${index}`}>
                              <td className="px-2 py-2 text-muted">{item.source_file}</td>
                              <td className="max-w-[220px] px-2 py-2 text-text"><div>{item.driver_name || item.driver_identifier}</div>{item.sha256 && <div className="break-all font-mono text-[9px] text-muted">{item.sha256}</div>}</td>
                              <td className="px-2 py-2 text-text">{item.cve_id || "—"}</td>
                              <td className="px-2 py-2 text-muted">{item.assessment_status}</td>
                              <td className="px-2 py-2 text-amber-300">{item.human_review_required ? "Required" : "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {previewRecords.length > 25 && <p className="px-2 py-2 text-[10px] text-muted">Showing the first 25 records; exports include the full available evidence set.</p>}
                    </div>
                  )}
                </div>
                {!!report.discrepancies.length && (
                  <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
                    <h3 className="mb-1 text-xs font-medium text-amber-200">Evidence discrepancies ({report.discrepancies.length})</h3>
                    {report.discrepancies.slice(0, 5).map((item, index) => <p key={index} className="text-[11px] text-amber-100">{String(item.issue || "Source records disagree.")}</p>)}
                  </div>
                )}
                {(report.warnings.length > 0 || report.limitations.length > 0) && (
                  <details className="rounded-md border border-border bg-black/10 p-3" open={report.warnings.length > 0}>
                    <summary className="cursor-pointer text-xs font-medium text-text">Warnings and evidence limitations</summary>
                    <ul className="mt-2 space-y-1">
                      {[...report.warnings, ...report.limitations].map((item, index) => <li key={index} className="text-[11px] text-muted">• {item}</li>)}
                    </ul>
                  </details>
                )}
                <div className="flex items-center gap-2 text-[10px] text-muted"><ShieldCheck className="h-3.5 w-3.5 text-green-400" />Evidence is traceable to its source file. Incomplete scan outputs are identified and excluded.</div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-3 text-sm font-semibold text-text">Quick CSV Exports</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mb-6">
        {exports.map((ex) => (
          <Card key={ex.key}>
            <CardHeader><CardTitle className="flex items-center gap-2"><FileSpreadsheet className="h-4 w-4 text-primary" />{ex.title}</CardTitle></CardHeader>
            <CardContent>
              <p className="text-sm text-muted mb-4">{ex.desc}</p>
              <a href={api.exportUrl(ex.key)} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-primary/30 bg-primary/10 text-primary hover:bg-primary/15 text-sm">
                <Download className="h-4 w-4" />Download CSV
              </a>
            </CardContent>
          </Card>
        ))}
        <Card>
          <CardHeader><CardTitle>Individual Driver Report</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-muted mb-3">Open a driver profile and use &quot;Export Driver Report&quot; for a per-driver evidence CSV (identity, blocklist, CVEs, evidence, risk, limitations).</p>
            <a href="/drivers" className="text-sm text-primary hover:underline">Go to Driver Inventory →</a>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Data Source Status & Freshness</CardTitle></CardHeader>
        <CardContent>
          <div className="text-xs text-muted mb-3">Last refresh: {formatDate(status?.last_refreshed)}. Use &quot;Reload CSV Data&quot; after regenerating analysis outputs.</div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-muted"><tr className="border-b border-border"><th className="text-left py-2 pr-3">Source</th><th className="text-left py-2 pr-3">Group</th><th className="text-left py-2 pr-3">Status</th><th className="text-left py-2 pr-3">Rows</th><th className="text-left py-2 pr-3">Health details</th><th className="text-left py-2">Last Modified</th></tr></thead>
              <tbody className="divide-y divide-border/60">
                {(status?.sources || []).map((s) => {
                  const health = sourceHealthPresentation(s);
                  return (
                  <tr key={s.key}>
                    <td className="py-2 pr-3 text-slate-200">{s.label}</td>
                    <td className="py-2 pr-3 text-muted">{s.group}</td>
                    <td className="py-2 pr-3"><Badge tone={health.tone}>{health.label}</Badge></td>
                    <td className="py-2 pr-3 text-muted">{s.row_count}</td>
                    <td className={`py-2 pr-3 text-xs ${s.health_state === "AVAILABLE_EMPTY" ? "text-sky-200" : "text-muted"}`}>{health.message}</td>
                    <td className="py-2 text-muted whitespace-nowrap">{formatDate(s.last_modified)}</td>
                  </tr>
                  );
                })}
                {!status && <tr><td className="py-4 text-muted" colSpan={6}>Load status from backend to view source freshness.</td></tr>}
              </tbody>
            </table>
          </div>
          {status?.warnings && status.warnings.length > 0 && (
            <div className="mt-4 space-y-2">
              {status.warnings.map((w, i) => <div key={i} className={`text-xs rounded border px-3 py-2 ${w.level === "warning" ? "border-amber-500/30 bg-amber-500/5 text-amber-100" : "border-sky-500/30 bg-sky-500/5 text-sky-100"}`}>[{w.code}] {w.message}</div>)}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
