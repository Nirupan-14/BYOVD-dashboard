"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Clock3, Database, Pause, Play, RefreshCw, Square, TimerReset } from "lucide-react";
import { api } from "@/lib/api";
import type { MonitorConfig, MonitorDriversResponse, MonitorLogFile, MonitorRun, MonitorStatus, OverviewResponse } from "@/lib/types";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { ErrorState, LoadingState } from "@/components/dashboard/states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";

function toneForStatus(s?: string | null) {
  const v = String(s || "").toLowerCase();
  if (["success", "completed", "running", "ok"].includes(v)) return "green" as const;
  if (["failed", "error", "stopped"].includes(v)) return "red" as const;
  if (["paused", "partial", "warning", "skipped", "timeout", "stale", "incomplete"].includes(v)) return "yellow" as const;
  return "gray" as const;
}
function num(v: unknown): number { const n = Number(v); return Number.isFinite(n) ? n : 0; }
function parseTs(v?: string | null): number | null { if (!v) return null; const t = Date.parse(v); return Number.isNaN(t) ? null : t; }
function fmtDur(seconds?: number | null) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "—";
  const s = Math.max(0, Math.round(seconds)); const m = Math.floor(s / 60); const r = s % 60; return m === 0 ? `${r}s` : `${m}m ${r}s`;
}
function stageCounts(run?: MonitorRun | null) {
  const stages = Array.isArray(run?.stages) ? run!.stages! : [];
  let success = 0, failed = 0, skipped = 0;
  for (const st of stages) {
    const status = String((st as any)?.status || "").toLowerCase();
    if (status === "success") success++; else if (status === "failed" || status === "timeout") failed++; else if (status === "skipped") skipped++;
  }
  return { success, failed, skipped, total: stages.length };
}

export default function MonitoringPage() {
  const [status, setStatus] = useState<MonitorStatus | null>(null);
  const [config, setConfig] = useState<MonitorConfig | null>(null);
  const [runs, setRuns] = useState<MonitorRun[]>([]);
  const [runHistory, setRunHistory] = useState({ total: 0, completed: 0, failed: 0, partial: 0, running: 0, incomplete: 0 });
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [selectedRun, setSelectedRun] = useState<MonitorRun | null>(null);
  const [logs, setLogs] = useState<MonitorLogFile[]>([]);
  const [logsRunId, setLogsRunId] = useState<string | null>(null);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [latestDrivers, setLatestDrivers] = useState<MonitorDriversResponse | null>(null);
  const [comparison, setComparison] = useState<import("@/lib/types").ComparisonResponse | null>(null);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [comparisonErr, setComparisonErr] = useState<string | null>(null);
  const [baseRunId, setBaseRunId] = useState<string>("");
  const [targetRunId, setTargetRunId] = useState<string>("");
  const [driverFilter, setDriverFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [configInterval, setConfigInterval] = useState<string>("300");
  const [savingConfig, setSavingConfig] = useState(false);
  const inFlight = useRef(false);
  const [nowMs, setNowMs] = useState<number>(Date.now());
  useEffect(() => { const id = window.setInterval(() => setNowMs(Date.now()), 1000); return () => window.clearInterval(id); }, []);

  const loadAll = useCallback(async (silent = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (!silent) { setLoading(true); setError(null); }
    try {
      const [s, c, r, o] = await Promise.all([
        api.monitorStatus(),
        api.monitorConfig(),
        api.monitorRuns(30),
        api.overview().catch(() => null),
      ]);
      setStatus(s); setConfig(c); setConfigInterval(String(c.interval_seconds ?? 300)); setRuns(r.items || []);
      setRunHistory(r.summary || { total: r.total || r.items?.length || 0, completed: 0, failed: 0, partial: 0, running: 0, incomplete: 0 });
      if (o) setOverview(o);
      const activeRunId = s.current_run_id || s.last_run_id || r.items?.[0]?.run_id || null;
      const runId = selectedRunId || activeRunId;
      if (!selectedRunId && activeRunId) setSelectedRunId(activeRunId);
      if (s.current_run_id && s.current_run_id !== selectedRunId) setSelectedRunId(s.current_run_id);
      const [detail, logsRes, drvRes] = await Promise.all([
        runId ? api.monitorRunDetail(runId).then(d => d.run || null).catch(() => null) : Promise.resolve(null),
        api.monitorLogs({ run_id: runId || undefined, tail_lines: 200 }).catch(() => ({ run_id: runId, found: false, logs: [], message: "Logs unavailable" })),
        runId ? api.monitorDrivers({ run_id: runId, limit: 500 }).catch(() => ({ run_id: runId, found: false, rows: [], total: 0, message: "Driver output unavailable" } as MonitorDriversResponse)) : Promise.resolve(null),
      ]);
      setSelectedRun(detail); setLogs((logsRes as any).logs || []); setLogsRunId((logsRes as any).run_id || runId || null); setLatestDrivers(drvRes);
      // default comparison selectors from latest two runs
      if (r.items?.length >= 2) {
        setTargetRunId((prev) => prev || String(r.items[0].run_id || ""));
        setBaseRunId((prev) => prev || String(r.items[1].run_id || ""));
      } else if (r.items?.length === 1) {
        setTargetRunId((prev) => prev || String(r.items[0].run_id || ""));
      }
      setError(null);
    } catch (e: any) { setError(e.message || "Failed to load monitoring data"); }
    finally { if (!silent) setLoading(false); inFlight.current = false; }
  }, [selectedRunId]);

  useEffect(() => { loadAll(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const pollMs = status?.scan_state === "running" || status?.scan_state === "stopping" ? 2000 : 5000; const id = window.setInterval(() => { loadAll(true); }, pollMs); return () => window.clearInterval(id); }, [loadAll, status?.scan_state]);

  const loadComparison = useCallback(async (opts?: { base?: string; target?: string; driver?: string; latest?: boolean }) => {
    setComparisonLoading(true); setComparisonErr(null);
    try {
      const base = (opts?.base ?? baseRunId).trim();
      const target = (opts?.target ?? targetRunId).trim();
      const driver = (opts?.driver ?? driverFilter).trim();
      let res;
      if (!opts?.latest && base && target) {
        res = await api.monitorCompareRuns({ base_run_id: base, target_run_id: target, ...(driver ? { driver } : {}) });
      } else if (driver && !base && !target) {
        res = await api.monitorCompareDriver({ driver });
      } else {
        // latest by default; if driver given apply via compare endpoint once runs known
        const latest = await api.monitorComparisonLatest();
        if (driver && latest.found && latest.base_run?.run_id && latest.target_run?.run_id) {
          res = await api.monitorCompareRuns({ base_run_id: String(latest.base_run.run_id), target_run_id: String(latest.target_run.run_id), driver });
        } else {
          res = latest;
        }
        if (res.base_run?.run_id) setBaseRunId(String(res.base_run.run_id));
        if (res.target_run?.run_id) setTargetRunId(String(res.target_run.run_id));
      }
      setComparison(res);
    } catch (e: any) {
      setComparisonErr(e.message || "Failed to load comparison.");
      setComparison(null);
    } finally {
      setComparisonLoading(false);
    }
  }, [baseRunId, targetRunId, driverFilter]);

  useEffect(() => { if (runs.length >= 2 && !comparison && !comparisonLoading) { void loadComparison({ latest: true }); } }, [runs, comparison, comparisonLoading, loadComparison]);

  useEffect(() => {
    if (!selectedRunId) return;
    let cancelled = false;
    (async () => {
      try {
        const [detail, logsRes, drvRes] = await Promise.all([
          api.monitorRunDetail(selectedRunId).then(d => d.run || null),
          api.monitorLogs({ run_id: selectedRunId, tail_lines: 200 }),
          api.monitorDrivers({ run_id: selectedRunId, limit: 500 }),
        ]);
        if (cancelled) return;
        setSelectedRun(detail); setLogs(logsRes.logs || []); setLogsRunId(logsRes.run_id || selectedRunId); setLatestDrivers(drvRes);
      } catch { /* keep existing */ }
    })();
    return () => { cancelled = true; };
  }, [selectedRunId]);

  const runAction = async (name: string, fn: () => Promise<any>, confirmMsg?: string) => {
    if (busyAction) return;
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    setBusyAction(name); setActionErr(null); setActionMsg(null);
    try { const res = await fn(); setActionMsg(res?.message || `${name} completed.`); await loadAll(true); }
    catch (e: any) { setActionErr(e.message || `${name} failed.`); }
    finally { setBusyAction(null); }
  };

  const onSaveConfig = async () => {
    const n = Number(configInterval);
    if (!Number.isInteger(n) || n < 10 || n > 86400) { setActionErr("Monitoring interval must be an integer between 10 and 86400 seconds."); return; }
    setSavingConfig(true); setActionErr(null); setActionMsg(null);
    try {
      const res = await api.monitorUpdateConfig({ interval_seconds: n });
      setConfig(res.config); setStatus(res.status); setActionMsg(res.message || "Configuration updated.");
      await loadAll(true);
    } catch (e: any) { setActionErr(e.message || "Failed to update configuration."); }
    finally { setSavingConfig(false); }
  };

  const onToggleAutoMonitoring = async (next: boolean) => {
    if (busyAction || savingConfig) return;
    setActionErr(null); setActionMsg(null);
    try {
      if (next) { setBusyAction("start"); const res = await api.monitorStart(); setActionMsg(res.message); }
      else {
        if (!window.confirm("Stop active monitoring? The current/next scheduled scan loop will be stopped.")) return;
        setBusyAction("stop"); const res = await api.monitorStop(); setActionMsg(res.message);
      }
      await loadAll(true);
    } catch (e: any) { setActionErr(e.message || "Failed to update monitoring state."); }
    finally { setBusyAction(null); }
  };

  const currentRun = runs.find(r => r.run_id === status?.current_run_id) || null;
  const schedulerState = status?.scheduler_state || status?.state || "stopped";
  const scanState = status?.scan_state || (status?.current_run_id ? "running" : "idle");
  const summary = useMemo(() => {
    const totalRuns = runHistory.total;
    const failedRuns = runHistory.failed;
    const completedRuns = runHistory.completed;
    const lastRun = runs[0] || null;
    const lastCompleted = status?.last_completed_at || lastRun?.ended_at || null;
    const interval = status?.interval_seconds || config?.interval_seconds || 300;
    let nextScan: string | null = null;
    const lastTs = parseTs(lastCompleted);
    if (schedulerState === "running") {
      if (lastTs) nextScan = new Date(lastTs + interval * 1000).toISOString();
      else nextScan = "Pending (first run in progress/scheduled)";
    } else if (schedulerState === "paused") {
      nextScan = "Paused";
    }
    let countdown: string | null = null;
    if (schedulerState === "running") {
      if (lastTs) {
        const diff = Math.max(0, Math.floor((lastTs + interval * 1000 - nowMs) / 1000));
        const m = Math.floor(diff / 60); const s = diff % 60;
        countdown = diff <= 0 ? "due now / starting soon" : `${m}m ${s}s`;
      } else {
        countdown = "waiting for first run";
      }
    } else if (schedulerState === "paused") {
      countdown = "paused";
    }
    const k = overview?.kpis as any;
    const selectedManifest = selectedRun || currentRun;
    const selectedManifestHasDriverOutput = Array.isArray(latestDrivers?.rows) && (latestDrivers?.total ?? 0) >= 0 && !!latestDrivers?.found && !!latestDrivers?.source_file;
    const driverDiff = (comparison?.domains as any)?.drivers || {};
    const driverCounts = driverDiff.counts || {};
    return {
      totalRuns, failedRuns, completedRuns, lastCompleted, nextScan, countdown,
      discovered: latestDrivers?.total ?? 0,
      uniqueCveEvidence: num(k?.total_unique_cves),
      potentialCveMatches: num(k?.potential_cve_driver_matches),
      confirmedDriverVulnerabilities: num(k?.confirmed_driver_vulnerabilities),
      blocklisted: num(k?.potential_blocklist_matches),
      missingSha: num(k?.drivers_with_missing_or_invalid_sha256),
      interval,
      selectedRunStatus: String(selectedManifest?.status || ""),
      selectedRunHasDriverOutput: selectedManifestHasDriverOutput,
      driverDiffReady: comparison?.status === "ok" && !driverDiff.incomplete && comparison?.comparable !== false,
      driversAdded: num(driverCounts.added),
      driversRemoved: num(driverCounts.removed),
      driversModified: num(driverCounts.modified),
    };
  }, [runs, runHistory, status, config, latestDrivers, overview, nowMs, selectedRun, currentRun, schedulerState, comparison]);
  const progress = useMemo(() => {
    const run = currentRun || selectedRun;
    if (["STALE", "INCOMPLETE"].includes(String(run?.monitoring_state || "").toUpperCase())) return null;
    if (!run || !Array.isArray(run.stages) || run.stages.length === 0) return null;
    const counts = stageCounts(run); const done = counts.success + counts.failed + counts.skipped;
    const runningStage = (run.stages as any[]).find((st) => String(st?.status || "").toLowerCase() === "running");
    const lastDone = [...(run.stages as any[])].reverse().find((st) => ["success","failed","skipped","timeout"].includes(String(st?.status||"").toLowerCase()));
    const liveProgress = run.progress;
    return {
      ...counts,
      done,
      pct: liveProgress?.overall_percent ?? (counts.total ? Math.round((done / counts.total) * 100) : 0),
      status: run.status || "unknown",
      runningStageName: liveProgress?.stage || runningStage?.name || null,
      stagePercent: liveProgress?.stage_percent ?? 0,
      processedDrivers: liveProgress?.processed_drivers ?? null,
      totalDrivers: liveProgress?.total_drivers ?? null,
      lastDoneStageName: lastDone?.name || null,
    };
  }, [currentRun, selectedRun]);
  const isRunning = schedulerState === "running";
  const isPaused = schedulerState === "paused";
  const schedulerActive = ["running", "paused", "stopping"].includes(schedulerState);
  const liveRun = currentRun || (status?.current_run_id ? selectedRun : null);
  const scanActive = ["running", "stopping"].includes(scanState) || !!status?.current_run_id || String(liveRun?.status || "").toLowerCase() === "running";

  return (
    <div>
      <PageHeader title="Automated Monitoring" description="One-click Windows driver scan orchestration through the local backend. Scans run real project scripts in isolated run folders; canonical CSV outputs and NVD cache are preserved."
        actions={<button onClick={() => loadAll(false)} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-border bg-card hover:bg-white/5 text-sm"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</button>} />
      {actionMsg && <div className="mb-4 rounded-md border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-100">{actionMsg}</div>}
      {actionErr && <div className="mb-4 rounded-md border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-200">{actionErr}</div>}
      {error && <ErrorState message={error} onRetry={() => loadAll(false)} />}
      {loading && !status && <LoadingState label="Loading monitoring dashboard..." />}
      {status && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-4">
              <div><CardTitle>Monitoring Controls</CardTitle><p className="text-xs text-muted mt-1">Real backend controls. Actions are disabled while a request is in progress.</p></div>
              <Badge tone={toneForStatus(schedulerState)}>{schedulerState}</Badge>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <button disabled={!!busyAction || schedulerActive || scanActive} onClick={() => runAction("start", () => api.monitorStart())} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-100 text-sm disabled:opacity-50"><Play className="h-4 w-4" />Start Monitoring (5-min default)</button>
              <button disabled={!!busyAction || status.worker_state === "idle"} onClick={() => runAction("stop", () => api.monitorStop(), status.current_run_id ? "Stop the active scan/monitoring safely? The current stage may finish before stopping." : "Stop active monitoring?")} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-red-500/30 bg-red-500/10 text-red-100 text-sm disabled:opacity-50"><Square className="h-4 w-4" />{scanActive && !schedulerActive ? "Stop Scan" : "Stop Monitoring/Scan"}</button>
              <button disabled={!!busyAction || !isRunning} onClick={() => runAction("pause", () => api.monitorPause())} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-100 text-sm disabled:opacity-50"><Pause className="h-4 w-4" />Pause Monitoring</button>
              <button disabled={!!busyAction || !isPaused} onClick={() => runAction("resume", () => api.monitorResume())} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-sky-500/30 bg-sky-500/10 text-sky-100 text-sm disabled:opacity-50"><Play className="h-4 w-4" />Resume Monitoring</button>
              <button disabled={!!busyAction || scanActive || schedulerActive} onClick={() => runAction("scan", () => api.monitorRun())} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-primary/30 bg-primary/10 text-sky-100 text-sm disabled:opacity-50"><Activity className="h-4 w-4" />{scanActive ? "Scan Running..." : "Start Complete Scan"}</button>
              {busyAction && <span className="text-xs text-muted self-center ml-2">Working: {busyAction}...</span>}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <StatCard title="Scheduler Status" value={schedulerState} icon={Activity} tone={toneForStatus(schedulerState) === "green" ? "green" : toneForStatus(schedulerState) === "red" ? "red" : "yellow"} subtitle={`Worker: ${status.worker_state || (status.worker_alive ? "running" : "idle")}`} />
            <StatCard title="Monitoring Health" value={status.monitoring_state || (status.worker_alive ? "RUNNING" : "STOPPED")} icon={Activity} tone={toneForStatus(status.monitoring_state)} subtitle={status.worker_alive ? "Monitoring active" : "No live monitoring worker"} />
            <StatCard title="Scan Execution" value={scanState} icon={Activity} tone={toneForStatus(scanState)} subtitle={status.scan_stop_requested ? "Graceful stop requested" : status.current_run_id ? `Run: ${status.current_run_id}` : "No active scan"} />
            <StatCard title="Device / OS" value={status.device_name || "unknown"} icon={Database} tone="blue" subtitle={`${status.os_name || status.platform || "unknown OS"} · ${status.os_version || ""}`} />
            <StatCard title="Current Scan ID" value={status.current_run_id || status.last_run_id || "—"} icon={TimerReset} tone={status.current_run_id ? "green" : "gray"} subtitle={status.current_run_id ? "Scan in progress" : "Latest completed scan"} />
            <StatCard title="Discovered Drivers (Latest Run)" value={summary.discovered} icon={CheckCircle2} tone="blue" subtitle={latestDrivers?.source_file ? `Source: ${latestDrivers.source_file}` : "No run driver output yet"} />
            <StatCard title="Added Drivers (Comparison)" value={summary.driverDiffReady ? summary.driversAdded : "N/A"} icon={AlertTriangle} tone={summary.driverDiffReady ? (summary.driversAdded > 0 ? "yellow" : "green") : "gray"} subtitle={summary.driverDiffReady ? "From latest complete comparison" : "Comparison incomplete/unavailable"} />
            <StatCard title="Modified Drivers (Comparison)" value={summary.driverDiffReady ? summary.driversModified : "N/A"} icon={AlertTriangle} tone={summary.driverDiffReady ? (summary.driversModified > 0 ? "yellow" : "green") : "gray"} subtitle={summary.driverDiffReady ? "From latest complete comparison" : "Comparison incomplete/unavailable"} />
            <StatCard title="Removed Drivers (Comparison)" value={summary.driverDiffReady ? summary.driversRemoved : "N/A"} icon={AlertTriangle} tone={summary.driverDiffReady ? (summary.driversRemoved > 0 ? "yellow" : "green") : "gray"} subtitle={summary.driverDiffReady ? "From latest complete comparison" : "Comparison incomplete/unavailable"} />
            <StatCard title="Missing SHA256 Hashes" value={summary.missingSha} icon={AlertTriangle} tone={summary.missingSha > 0 ? "yellow" : "green"} subtitle="From real CSV overview (missing/invalid SHA256)" />
            <StatCard title="Blocklisted Drivers" value={summary.blocklisted} icon={AlertTriangle} tone={summary.blocklisted > 0 ? "red" : "green"} subtitle="Potential blocklist matches (CSV overview)" />
            <StatCard title="Unique CVE Evidence (NVD)" value={summary.uniqueCveEvidence} icon={AlertTriangle} tone="blue" subtitle="NVD evidence signals; not confirmed vulnerabilities" />
            <StatCard title="Potential CVE/Driver Matches" value={summary.potentialCveMatches} icon={AlertTriangle} tone={summary.potentialCveMatches > 0 ? "yellow" : "green"} subtitle="Requires manual applicability review" />
            <StatCard title="Confirmed Driver Vulnerabilities" value={summary.confirmedDriverVulnerabilities} icon={AlertTriangle} tone={summary.confirmedDriverVulnerabilities > 0 ? "red" : "green"} subtitle="Explicit driver-level confirmation only" />
            <StatCard title="Total Completed Scans" value={summary.completedRuns} icon={CheckCircle2} tone="blue" subtitle={`${summary.totalRuns} run folders; partial: ${runHistory.partial}, incomplete: ${runHistory.incomplete}`} />
            <StatCard title="Failed Scans" value={summary.failedRuns} icon={AlertTriangle} tone={summary.failedRuns > 0 ? "red" : "green"} subtitle="Only failed/timeout manifests" />
            <StatCard
              title="Dashboard Data Run"
              value={overview?.monitoring_run?.run_id || "Canonical"}
              icon={Database}
              tone={overview?.monitoring_run ? "green" : "gray"}
              subtitle={overview?.monitoring_run
                ? `${overview.monitoring_run.platform || "unknown platform"} · ${overview.monitoring_run.status || "unknown"} · ${formatDate(overview.monitoring_run.scan_time)}`
                : overview?.latest_monitoring_run
                  ? `Latest attempt ${overview.latest_monitoring_run.status || "unknown"}; retaining canonical data`
                  : "No complete monitoring run selected"}
            />
            <StatCard title="Last Scan Time" value={formatDate(summary.lastCompleted)} icon={Clock3} tone="gray" subtitle={status.last_run_id ? `Last run: ${status.last_run_id}` : "No scans yet"} />
            <StatCard title="Next Scheduled Scan" value={typeof summary.nextScan === "string" && summary.nextScan.includes("T") ? formatDate(summary.nextScan) : (summary.nextScan || "Not scheduled")} icon={TimerReset} tone="gray" subtitle={`Interval: ${summary.interval}s${summary.countdown ? ` • Countdown: ${summary.countdown}` : ""}`} />
          </div>

          <Card>
            <CardHeader><CardTitle>Current Scan Progress</CardTitle></CardHeader>
            <CardContent>
              {!progress ? <p className="text-sm text-muted">No active/selected run stage data available yet. Start a scan to see stage progress.</p> : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm gap-3">
                    <div className="text-slate-200 min-w-0 truncate">Run {liveRun?.run_id || selectedRun?.run_id || "—"} <span className="text-muted">({String(progress.status)})</span></div>
                    <div className="text-muted shrink-0">{progress.done}/{progress.total} stages ({progress.pct}% overall)</div>
                  </div>
                  <div className="h-2 rounded bg-white/10 overflow-hidden"><div className="h-full bg-primary transition-all" style={{ width: `${progress.pct}%` }} /></div>
                  <div className="text-xs text-muted">
                    {String(progress.status).toLowerCase() === "running"
                      ? `${progress.runningStageName ? `Current stage: ${progress.runningStageName}` : "Current stage: starting..."} · ${progress.stagePercent}%${progress.processedDrivers !== null && progress.totalDrivers !== null ? ` · ${progress.processedDrivers}/${progress.totalDrivers} drivers` : ""}`
                      : (progress.lastDoneStageName ? `Last completed stage: ${progress.lastDoneStageName}` : "No completed stages yet")}
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <Badge tone="green">Success: {progress.success}</Badge><Badge tone="red">Failed: {progress.failed}</Badge><Badge tone="yellow">Skipped: {progress.skipped}</Badge>
                    <Badge tone={status.alert_evaluation_state === "failed" ? "red" : status.alert_evaluation_state === "success" ? "green" : "gray"}>
                      Alerts: {status.alert_evaluation_state || "idle"}
                    </Badge>
                  </div>
                  {status.alert_evaluation_message && (
                    <div className="text-xs text-muted break-words">
                      Alert evaluation: {status.alert_evaluation_message}
                      {status.alert_evaluation_updated_at ? ` (${formatDate(status.alert_evaluation_updated_at)})` : ""}
                    </div>
                  )}
                  {status.last_error && <div className="text-xs text-red-200 break-words">Last error: {status.last_error}</div>}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Card className="min-w-0">
              <CardHeader><CardTitle>Scan History</CardTitle></CardHeader>
              <CardContent>
                {runs.length === 0 ? <p className="text-sm text-muted">No scan runs found yet.</p> : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead className="text-muted">
                        <tr className="border-b border-border">
                          <th className="text-left py-2 pr-3">Run ID</th>
                          <th className="text-left py-2 pr-3">Start</th>
                          <th className="text-left py-2 pr-3">End</th>
                          <th className="text-left py-2 pr-3">Duration</th>
                          <th className="text-left py-2 pr-3">Status</th>
                          <th className="text-left py-2 pr-3">S/F/Sk</th>
                          <th className="text-left py-2">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {runs.map((r) => {
                          const c = stageCounts(r);
                          const rid = String(r.run_id || "");
                          const selected = rid && rid === selectedRunId;
                          return (
                            <tr key={rid || Math.random()} className={selected ? "bg-primary/5" : ""}>
                              <td className="py-2 pr-3 font-mono text-xs text-slate-300 whitespace-nowrap">{rid || "—"}</td>
                              <td className="py-2 pr-3 text-muted whitespace-nowrap">{formatDate(r.started_at as string)}</td>
                              <td className="py-2 pr-3 text-muted whitespace-nowrap">{formatDate(r.ended_at as string)}</td>
                              <td className="py-2 pr-3 text-muted whitespace-nowrap">{fmtDur(r.duration_seconds as number | null)}</td>
                              <td className="py-2 pr-3"><Badge tone={toneForStatus(r.status as string)}>{String(r.status || "unknown")}</Badge></td>
                              <td className="py-2 pr-3 text-muted whitespace-nowrap">{c.success}/{c.failed}/{c.skipped}</td>
                              <td className="py-2">
                                <button onClick={() => setSelectedRunId(rid)} className="text-xs px-2 py-1 rounded border border-border hover:bg-white/5 text-slate-200">Inspect</button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader><CardTitle>Run Manifest / Details</CardTitle></CardHeader>
              <CardContent>
                {!selectedRun ? <p className="text-sm text-muted">Select a run to inspect manifest details.</p> : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div><span className="text-muted">Run ID: </span><span className="font-mono text-slate-300 break-all">{String(selectedRun.run_id || "—")}</span></div>
                      <div><span className="text-muted">Status: </span><Badge tone={toneForStatus(selectedRun.status as string)}>{String(selectedRun.status || "unknown")}</Badge></div>
                      <div><span className="text-muted">Start: </span><span className="text-slate-300">{formatDate(selectedRun.started_at as string)}</span></div>
                      <div><span className="text-muted">End: </span><span className="text-slate-300">{formatDate(selectedRun.ended_at as string)}</span></div>
                      <div><span className="text-muted">Mode: </span><span className="text-slate-300">{String(selectedRun.mode || "—")}</span></div>
                      <div><span className="text-muted">Duration: </span><span className="text-slate-300">{fmtDur(selectedRun.duration_seconds as number | null)}</span></div>
                    </div>
                    {selectedRun.error ? <div className="text-xs text-red-200 break-words">Error: {String(selectedRun.error)}</div> : null}
                    <div className="border border-border rounded-md overflow-hidden">
                      <div className="px-3 py-2 text-xs text-muted border-b border-border bg-white/[0.02]">Stage results</div>
                      <div className="max-h-56 overflow-auto">
                        <table className="min-w-full text-xs">
                          <thead className="text-muted sticky top-0 bg-[#0f1722]"><tr className="border-b border-border"><th className="text-left py-2 px-3">Stage</th><th className="text-left py-2 px-3">Status</th><th className="text-left py-2 px-3">Message</th></tr></thead>
                          <tbody className="divide-y divide-border/60">
                            {(Array.isArray(selectedRun.stages) ? selectedRun.stages : []).map((st: any, i: number) => (
                              <tr key={`${st?.name || i}`}>
                                <td className="py-2 px-3 text-slate-200 whitespace-nowrap">{String(st?.name || "—")}</td>
                                <td className="py-2 px-3"><Badge tone={toneForStatus(st?.status)}>{String(st?.status || "—")}</Badge></td>
                                <td className="py-2 px-3 text-muted break-words">{String(st?.message || st?.error || "—")}</td>
                              </tr>
                            ))}
                            {(!Array.isArray(selectedRun.stages) || selectedRun.stages.length === 0) && <tr><td className="py-3 px-3 text-muted" colSpan={3}>No stage details in manifest.</td></tr>}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    <details className="border border-border rounded-md">
                      <summary className="px-3 py-2 text-xs text-muted cursor-pointer">Raw manifest JSON</summary>
                      <pre className="p-3 text-[11px] overflow-auto max-h-64 text-slate-300 whitespace-pre-wrap break-words">{JSON.stringify(selectedRun, null, 2)}</pre>
                    </details>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Card className="min-w-0">
              <CardHeader className="flex-row items-center justify-between gap-4">
                <div><CardTitle>Live Monitoring Logs</CardTitle><p className="text-xs text-muted mt-1">Auto-refreshes every 5s. Showing latest run logs{logsRunId ? ` (${logsRunId})` : ""}.</p></div>
                <button onClick={() => loadAll(true)} className="text-xs px-2 py-1 rounded border border-border hover:bg-white/5">Refresh</button>
              </CardHeader>
              <CardContent>
                {logs.length === 0 ? <p className="text-sm text-muted">No logs found for the selected run.</p> : (
                  <div className="space-y-3 max-h-[420px] overflow-auto pr-1">
                    {logs.map((lf) => {
                      const stage = lf.name.replace(/^\d+_/, "").replace(/\.(stdout|stderr)\.log$/, "").replace(/\.log$/, "");
                      const stream = lf.name.includes("stderr") ? "stderr" : lf.name.includes("stdout") ? "stdout" : "log";
                      const rows = lf.tail.slice(-200).map((line, idx) => {
                        const m = line.match(/^(.+?)\s+\|\s+(DEBUG|INFO|WARNING|ERROR|CRITICAL)\s+\|\s+(.*)$/i);
                        const ts = m?.[1] || "—";
                        const level = m?.[2]?.toUpperCase() || "INFO";
                        const msg = m?.[3] || line;
                        const logStatus = level === "ERROR" || level === "CRITICAL" ? "failed" : level === "WARNING" ? "warning" : "info";
                        return { id: `${lf.name}-${idx}`, ts, stage, stream, level, msg, status: logStatus };
                      });
                      return (
                        <div key={lf.path} className="border border-border rounded-md overflow-hidden">
                          <div className="px-3 py-2 text-xs bg-white/[0.02] border-b border-border flex items-center justify-between gap-2">
                            <span className="text-slate-200 font-mono truncate">{lf.name}</span>
                            <span className="text-muted shrink-0">{rows.length} lines</span>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="min-w-full text-[11px]">
                              <thead className="text-muted bg-[#0f1722]">
                                <tr className="border-b border-border">
                                  <th className="text-left py-2 px-2 whitespace-nowrap">Timestamp</th>
                                  <th className="text-left py-2 px-2 whitespace-nowrap">Stage</th>
                                  <th className="text-left py-2 px-2 whitespace-nowrap">Stream</th>
                                  <th className="text-left py-2 px-2 whitespace-nowrap">Level</th>
                                  <th className="text-left py-2 px-2">Message</th>
                                  <th className="text-left py-2 px-2 whitespace-nowrap">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border/50">
                                {rows.length === 0 ? <tr><td colSpan={6} className="py-2 px-2 text-muted">(empty log)</td></tr> : rows.map((r) => (
                                  <tr key={r.id}>
                                    <td className="py-1.5 px-2 text-muted whitespace-nowrap font-mono">{r.ts}</td>
                                    <td className="py-1.5 px-2 text-slate-300 whitespace-nowrap">{r.stage}</td>
                                    <td className="py-1.5 px-2 text-muted">{r.stream}</td>
                                    <td className="py-1.5 px-2"><Badge tone={r.level === "ERROR" || r.level === "CRITICAL" ? "red" : r.level === "WARNING" ? "yellow" : "gray"}>{r.level}</Badge></td>
                                    <td className="py-1.5 px-2 text-slate-300 break-words min-w-[220px]">{r.msg}</td>
                                    <td className="py-1.5 px-2"><Badge tone={r.status === "failed" ? "red" : r.status === "success" ? "green" : "gray"}>{r.status}</Badge></td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader><CardTitle>Monitoring Configuration</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="text-sm">
                    <span className="block text-muted mb-1">Monitoring interval (seconds)</span>
                    <input type="number" min={10} max={86400} value={configInterval} onChange={(e) => setConfigInterval(e.target.value)}
                      className="w-full rounded-md border border-border bg-bg2 px-3 py-2 text-sm outline-none focus:border-primary/50" />
                    <span className="text-[11px] text-muted mt-1 block">Min 10s, max 86400s. Used by continuous monitoring loop.</span>
                  </label>
                  <div className="text-sm">
                    <span className="block text-muted mb-1">Automatic continuous monitoring</span>
                    <button onClick={() => onToggleAutoMonitoring(!schedulerActive)} disabled={!!busyAction || savingConfig || status.worker_state === "stopping" || (scanActive && !schedulerActive)}
                      className={`inline-flex items-center gap-2 px-3 py-2 rounded-md border text-sm disabled:opacity-50 ${schedulerActive ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-100" : "border-border bg-card text-slate-200"}`}>
                      {schedulerActive ? "Enabled" : "Disabled"}
                    </button>
                    <span className="text-[11px] text-muted mt-1 block">Toggle starts/stops the backend monitoring worker (with confirmation on stop).</span>
                  </div>
                </div>
                <div className="text-xs text-muted">
                  Windows sign-in auto-start: <span className="text-slate-300">{config?.autostart_enabled ? "enabled" : "disabled"}</span>.
                  {" "}Configure with the Windows Task Scheduler setup/disable scripts.
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={onSaveConfig} disabled={savingConfig || !!busyAction} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-primary/30 bg-primary/10 text-sky-100 text-sm disabled:opacity-50">
                    {savingConfig ? "Saving..." : "Save Configuration"}
                  </button>
                  <button onClick={() => loadAll(false)} disabled={savingConfig || !!busyAction} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-border bg-card hover:bg-white/5 text-sm disabled:opacity-50">Reload</button>
                </div>
                <div className="text-xs text-muted space-y-1 border-t border-border/70 pt-3">
                  <div>Scheduler: <span className="text-slate-300">{schedulerState}</span> · Scan: <span className="text-slate-300">{scanState}</span> · Worker: <span className="text-slate-300">{status.worker_state || "unknown"}</span></div>
                  <div>Runs dir: <span className="font-mono text-slate-300 break-all">{config?.runs_dir || status.runs_dir}</span></div>
                  <div>Canonical CSV outputs preserved: <span className="text-slate-300">{String(status.canonical_outputs_preserved)}</span> | NVD cache preserved: <span className="text-slate-300">{String(status.nvd_cache_preserved)}</span></div>
                  <div>Platform: <span className="text-slate-300">{status.platform}</span> (Windows discovery stages are skipped on non-Windows by design)</div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="min-w-0">
            <CardHeader className="flex-row items-center justify-between gap-4">
              <div>
                <CardTitle>Scan Comparison & Change Detection</CardTitle>
                <p className="text-xs text-muted mt-1">Compares actual run output files (CSV/manifest). Missing/incomplete data is marked incomplete; no fake changes.</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={comparison?.status === "ok" ? "green" : comparison?.status === "incomplete" ? "yellow" : "gray"}>{comparison?.status || "not loaded"}</Badge>
                <button onClick={() => loadComparison({ latest: true, driver: driverFilter.trim() || undefined })} disabled={comparisonLoading} className="text-xs px-2 py-1 rounded border border-border hover:bg-white/5 disabled:opacity-50">{comparisonLoading ? "Loading..." : "Load Latest"}</button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <label className="text-xs">
                  <span className="block text-muted mb-1">Base run (older)</span>
                  <select value={baseRunId} onChange={(e)=>setBaseRunId(e.target.value)} className="w-full rounded-md border border-border bg-bg2 px-2 py-2 text-sm">
                    <option value="">Select base run</option>
                    {runs.map(r => <option key={`b-${r.run_id}`} value={String(r.run_id||"")}>{String(r.run_id||"")} ({String(r.status||"")})</option>)}
                  </select>
                </label>
                <label className="text-xs">
                  <span className="block text-muted mb-1">Target run (newer)</span>
                  <select value={targetRunId} onChange={(e)=>setTargetRunId(e.target.value)} className="w-full rounded-md border border-border bg-bg2 px-2 py-2 text-sm">
                    <option value="">Select target run</option>
                    {runs.map(r => <option key={`t-${r.run_id}`} value={String(r.run_id||"")}>{String(r.run_id||"")} ({String(r.status||"")})</option>)}
                  </select>
                </label>
                <label className="text-xs">
                  <span className="block text-muted mb-1">Driver filter (name or SHA256)</span>
                  <input value={driverFilter} onChange={(e)=>setDriverFilter(e.target.value)} placeholder="e.g. rtpdump.sys or sha256..." className="w-full rounded-md border border-border bg-bg2 px-2 py-2 text-sm" />
                </label>
                <div className="flex items-end gap-2">
                  <button disabled={comparisonLoading || !baseRunId || !targetRunId || baseRunId===targetRunId} onClick={() => loadComparison({ base: baseRunId, target: targetRunId, driver: driverFilter.trim() || undefined })} className="px-3 py-2 rounded-md border border-primary/30 bg-primary/10 text-sky-100 text-sm disabled:opacity-50">Compare Runs</button>
                  <button disabled={comparisonLoading} onClick={() => { setDriverFilter(""); if (baseRunId && targetRunId) loadComparison({base: baseRunId, target: targetRunId, driver: ""}); else loadComparison({latest:true}); }} className="px-3 py-2 rounded-md border border-border bg-card text-sm disabled:opacity-50">Clear Filter</button>
                </div>
              </div>

              {baseRunId && targetRunId && baseRunId === targetRunId && <div className="text-xs text-amber-200">Choose two different runs to compare.</div>}
              {comparisonErr && <div className="rounded-md border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-200">{comparisonErr}</div>}

              {!comparison && !comparisonLoading && <p className="text-sm text-muted">No comparison loaded yet. Load latest or select two runs.</p>}
              {comparison && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
                    <div className="rounded border border-border bg-white/[0.02] p-3"><div className="text-muted">Base run</div><div className="font-mono text-slate-300 break-all">{comparison.base_run?.run_id || "—"}</div><div className="text-muted mt-1">{comparison.base_run?.platform || "unknown platform"} • {String(comparison.base_run?.status || "—")}</div></div>
                    <div className="rounded border border-border bg-white/[0.02] p-3"><div className="text-muted">Target run</div><div className="font-mono text-slate-300 break-all">{comparison.target_run?.run_id || "—"}</div><div className="text-muted mt-1">{comparison.target_run?.platform || "unknown platform"} • {String(comparison.target_run?.status || "—")}</div></div>
                    <div className="rounded border border-border bg-white/[0.02] p-3"><div className="text-muted">Comparable</div><div className="text-slate-200 mt-1">{String(comparison.comparable ?? "—")}</div><div className="text-muted mt-1">Status: {comparison.status}</div></div>
                    <div className="rounded border border-border bg-white/[0.02] p-3"><div className="text-muted">Driver filter</div><div className="text-slate-200 mt-1 break-all">{comparison.driver_filter || "(none)"}</div><div className="text-muted mt-1">Incomplete: {String(comparison.incomplete ?? false)}</div></div>
                  </div>

                  {comparison.incomplete_reasons && comparison.incomplete_reasons.length > 0 && (
                    <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-100 space-y-1">
                      <div className="font-medium">Comparison marked incomplete / guarded</div>
                      {comparison.incomplete_reasons.slice(0,8).map((r,i)=><div key={i}>• {r}</div>)}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                    {(["drivers","blocklist","cves","risk"] as const).map((k) => {
                      const d: any = (comparison.domains || {})[k] || {};
                      const c = d.counts || {};
                      return (
                        <div key={k} className="rounded border border-border bg-white/[0.02] p-3 text-xs">
                          <div className="flex items-center justify-between gap-2"><span className="uppercase tracking-wide text-muted">{k}</span><Badge tone={d.incomplete ? "yellow" : "green"}>{d.incomplete ? "incomplete" : "ready"}</Badge></div>
                          <div className="mt-2 text-slate-200">+{Number(c.added||0)} / -{Number(c.removed||0)} / ~{Number(c.modified||0)}</div>
                          <div className="mt-1 text-muted break-words">{d.message || (d.base_file || d.target_file ? `${d.base_file || "?"} → ${d.target_file || "?"}` : "No output")}</div>
                        </div>
                      );
                    })}
                  </div>

                  {(["drivers","blocklist","cves","risk"] as const).map((k) => {
                    const d: any = (comparison.domains || {})[k];
                    if (!d) return null;
                    const rows = [
                      ...((d.added||[]).slice(0,10).map((x:any)=>({kind:"added", x}))),
                      ...((d.removed||[]).slice(0,10).map((x:any)=>({kind:"removed", x}))),
                      ...((d.modified||[]).slice(0,10).map((x:any)=>({kind:"modified", x}))),
                    ];
                    return (
                      <div key={`tbl-${k}`} className="border border-border rounded-md overflow-hidden">
                        <div className="px-3 py-2 text-xs bg-white/[0.02] border-b border-border flex items-center justify-between gap-2">
                          <span className="text-slate-200 uppercase tracking-wide">{k} changes</span>
                          <span className="text-muted">showing up to 10 per type</span>
                        </div>
                        {d.incomplete ? <div className="px-3 py-3 text-xs text-amber-100">{d.message || "Incomplete comparison for this domain."}</div> : rows.length === 0 ? <div className="px-3 py-3 text-xs text-muted">No changes detected.</div> : (
                          <div className="overflow-x-auto">
                            <table className="min-w-full text-xs">
                              <thead className="text-muted"><tr className="border-b border-border"><th className="text-left py-2 px-3">Type</th><th className="text-left py-2 px-3">Driver</th><th className="text-left py-2 px-3">Identity</th><th className="text-left py-2 px-3">Details</th></tr></thead>
                              <tbody className="divide-y divide-border/60">
                                {rows.map((r:any, idx:number) => {
                                  const x = r.x || {};
                                  const driver = x.driver_name || x.DriverName || x.row?.DriverName || x.row?.Name || x.cve_id || "—";
                                  const ident = x.sha256 ? `sha256:${String(x.sha256).slice(0,12)}...` : (x.identity_key || "name-only");
                                  let details = "";
                                  if (r.kind === "modified") {
                                    const changes = x.changes || {};
                                    details = Object.keys(changes).slice(0,4).map((kk)=>`${kk}: ${changes[kk]?.from ?? ""} -> ${changes[kk]?.to ?? ""}`).join("; ");
                                  } else if (k === "cves") {
                                    details = `${x.cve_id || ""} ${x.details?.verdict || ""} ${x.details?.severity || ""}`.trim();
                                  } else {
                                    const row = x.row || {};
                                    details = row.BlocklistStatus || row.RiskLevel || row.Path || row.Company || "";
                                  }
                                  return (
                                    <tr key={`${k}-${r.kind}-${idx}`}>
                                      <td className="py-2 px-3"><Badge tone={r.kind==="added"?"green":r.kind==="removed"?"red":"yellow"}>{r.kind}</Badge></td>
                                      <td className="py-2 px-3 text-slate-200 break-words">{String(driver)}</td>
                                      <td className="py-2 px-3 text-muted font-mono break-all">{String(ident)}</td>
                                      <td className="py-2 px-3 text-muted break-words">{details || "—"}</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
