"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity, AlertTriangle, ArrowUpRight, Bell, Bug, Database, FileWarning, Hash,
  HardDrive, History, Play, RefreshCw, ShieldAlert, Square,
} from "lucide-react";
import Link from "next/link";
import { api } from "@/lib/api";
import type {
  AlertHistoryResponse, AlertSummaryResponse, MonitorRunsResponse, MonitorStatus,
  OverviewPipelineStage, OverviewResponse,
} from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard/page-header";
import { useDashboardSnapshotRefresh } from "@/components/dashboard/snapshot-watcher";
import { StatCard } from "@/components/dashboard/stat-card";
import { LoadingState, ErrorState, EmptyState } from "@/components/dashboard/states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DonutChart } from "@/components/charts/donut-chart";
import { SimpleBarChart } from "@/components/charts/bar-chart";
import { RefreshControl, type RefreshFeedback } from "@/components/dashboard/refresh-control";
import { sourceHealthPresentation } from "@/lib/source-health";

const QUICK_LINKS = [
  { label: "Driver Inventory", href: "/drivers" },
  { label: "Microsoft Blocklist", href: "/blocklist" },
  { label: "NVD / CVE Analysis", href: "/cve-analysis" },
  { label: "Driver Evidence", href: "/driver-evidence" },
  { label: "Risk Assessment", href: "/risk-assessment" },
  { label: "Monitoring", href: "/monitoring" },
  { label: "Alerts & Notifications", href: "/alerts" },
  { label: "AI Assistant", href: "/ai-assistant" },
  { label: "Reports & Exports", href: "/reports" },
];

function countText(value: number | null | undefined, available = true): string {
  return available && value !== null && value !== undefined ? new Intl.NumberFormat().format(value) : "Unavailable";
}

function activityTimestamp(item: Record<string, unknown>): string {
  for (const key of ["timestamp", "created_at", "occurred_at", "detected_at", "last_detected_at", "ended_at", "started_at"]) {
    if (typeof item[key] === "string" && item[key]) return item[key] as string;
  }
  return "";
}

function stageBadge(stage: OverviewPipelineStage) {
  if (!stage.available) return <Badge tone="gray">Unavailable</Badge>;
  if (stage.record_count === 0) return <Badge tone="gray">Available · 0 records</Badge>;
  return <Badge tone="blue">{countText(stage.record_count)} records</Badge>;
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [monitorStatus, setMonitorStatus] = useState<MonitorStatus | null>(null);
  const [monitorRuns, setMonitorRuns] = useState<MonitorRunsResponse | null>(null);
  const [alertSummary, setAlertSummary] = useState<AlertSummaryResponse | null>(null);
  const [alertHistory, setAlertHistory] = useState<AlertHistoryResponse | null>(null);
  const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({});
  const [refreshingSection, setRefreshingSection] = useState<string | null>(null);
  const [refreshFeedback, setRefreshFeedback] = useState<Record<string, RefreshFeedback | undefined>>({});
  const [scanStarting, setScanStarting] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const refreshLock = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setOverviewError(null);
    const results = await Promise.allSettled([
      api.overview(),
      api.monitorStatus(),
      api.monitorRuns(50),
      api.alertSummary(),
      api.alertHistory(10),
    ]);

    const errors: Record<string, string> = {};
    if (results[0].status === "fulfilled") setData(results[0].value);
    else setOverviewError(results[0].reason instanceof Error ? results[0].reason.message : "Failed to load overview data.");
    if (results[1].status === "fulfilled") setMonitorStatus(results[1].value);
    else {
      setMonitorStatus(null);
      errors.monitorStatus = results[1].reason instanceof Error ? results[1].reason.message : "Monitoring status is unavailable.";
    }
    if (results[2].status === "fulfilled") setMonitorRuns(results[2].value);
    else {
      setMonitorRuns(null);
      errors.monitorRuns = results[2].reason instanceof Error ? results[2].reason.message : "Monitoring history is unavailable.";
    }
    if (results[3].status === "fulfilled") setAlertSummary(results[3].value);
    else {
      setAlertSummary(null);
      errors.alertSummary = results[3].reason instanceof Error ? results[3].reason.message : "Alert summary is unavailable.";
    }
    if (results[4].status === "fulfilled") setAlertHistory(results[4].value);
    else {
      setAlertHistory(null);
      errors.alertHistory = results[4].reason instanceof Error ? results[4].reason.message : "Alert history is unavailable.";
    }
    setSectionErrors(errors);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);
  useDashboardSnapshotRefresh(load);
  useEffect(() => {
    const inventory = data?.device_inventory;
    const analyzing = inventory?.latest_attempt?.analysis_pipeline?.status === "running";
    if (loading || (inventory?.scan_status !== "running" && !analyzing)) return;
    const timer = window.setTimeout(() => { void load(); }, 1500);
    return () => window.clearTimeout(timer);
  }, [
    data?.device_inventory?.scan_status,
    data?.device_inventory?.latest_attempt?.analysis_pipeline?.status,
    loading,
    load,
  ]);

  const scanNow = async () => {
    if (scanStarting) return;
    setScanStarting(true);
    setScanError(null);
    try {
      await api.scanDrivers();
      await load();
    } catch (error) {
      setScanError(error instanceof Error ? error.message : "Could not start the driver scan.");
    } finally {
      setScanStarting(false);
    }
  };

  const runSectionRefresh = async (section: string, action: () => Promise<string>) => {
    if (refreshLock.current) return;
    refreshLock.current = true;
    setRefreshingSection(section);
    setRefreshFeedback((current) => ({ ...current, [section]: undefined }));
    try {
      const message = await action();
      setRefreshFeedback((current) => ({ ...current, [section]: { type: "success", message } }));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Refresh failed.";
      setRefreshFeedback((current) => ({ ...current, [section]: { type: "error", message } }));
    } finally {
      refreshLock.current = false;
      setRefreshingSection(null);
    }
  };

  const refreshCsvOverview = async (section: "evidence" | "risk" | "sources") => {
    await api.refresh();
    const overviewRequest = api.overview();
    if (section === "evidence") {
      const [overview, evidence] = await Promise.all([
        overviewRequest,
        api.evidence({ source: "project_csv", page: 1, page_size: 1 }),
      ]);
      setData(overview);
      return `CSV snapshot reloaded; ${evidence.total} driver-level evidence records available.`;
    }
    if (section === "risk") {
      const [overview, risk] = await Promise.all([
        overviewRequest,
        api.risk({ source: "project_csv", page: 1, page_size: 1 }),
      ]);
      setData(overview);
      return `CSV snapshot reloaded; ${risk.total} risk assessment records available.`;
    }
    const overview = await overviewRequest;
    setData(overview);
    return `CSV source health reloaded at ${formatDate(overview.last_refreshed)}.`;
  };

  const refreshMonitoring = async () => {
    const results = await Promise.allSettled([api.monitorStatus(), api.monitorRuns(50)]);
    const failures: string[] = [];
    if (results[0].status === "fulfilled") setMonitorStatus(results[0].value);
    else {
      setMonitorStatus(null);
      failures.push(results[0].reason instanceof Error ? results[0].reason.message : "Monitoring status unavailable.");
    }
    if (results[1].status === "fulfilled") setMonitorRuns(results[1].value);
    else {
      setMonitorRuns(null);
      failures.push(results[1].reason instanceof Error ? results[1].reason.message : "Monitoring history unavailable.");
    }
    setSectionErrors((current) => ({
      ...current,
      monitorStatus: results[0].status === "rejected" ? failures[0] : "",
      monitorRuns: results[1].status === "rejected" ? failures[failures.length - 1] : "",
    }));
    if (failures.length) throw new Error(failures.join(" "));
    return "Monitoring status and run history updated from the read-only API.";
  };

  const refreshAlerts = async () => {
    const results = await Promise.allSettled([api.alertSummary(), api.alertHistory(10)]);
    const failures: string[] = [];
    if (results[0].status === "fulfilled") setAlertSummary(results[0].value);
    else {
      setAlertSummary(null);
      failures.push(results[0].reason instanceof Error ? results[0].reason.message : "Alert summary unavailable.");
    }
    if (results[1].status === "fulfilled") setAlertHistory(results[1].value);
    else {
      setAlertHistory(null);
      failures.push(results[1].reason instanceof Error ? results[1].reason.message : "Alert history unavailable.");
    }
    setSectionErrors((current) => ({
      ...current,
      alertSummary: results[0].status === "rejected" ? failures[0] : "",
      alertHistory: results[1].status === "rejected" ? failures[failures.length - 1] : "",
    }));
    if (failures.length) throw new Error(failures.join(" "));
    return "Alert summary and history updated from the read-only API.";
  };

  const kpis = data?.kpis;
  const inventory = data?.device_inventory;
  const pipelineStatus = inventory?.latest_attempt?.analysis_pipeline?.status;
  const inventoryStatus = pipelineStatus === "running"
    ? "ANALYSING"
    : inventory?.scan_status === "running"
      ? "SCANNING"
    : inventory?.scan_status === "failed"
      ? "FAILED"
      : inventory?.scan_status === "cancelled"
        ? "CANCELLED"
        : inventory?.scan_status === "success"
          ? inventory.inventory_freshness === "stale" ? "STALE" : "COMPLETED"
          : inventory?.scan_status === "not_scanned"
            ? "NOT SCANNED"
            : "UNAVAILABLE";
  const inventoryStatusTone = inventoryStatus === "COMPLETED" ? "green"
    : inventoryStatus === "SCANNING" || inventoryStatus === "ANALYSING" ? "blue"
      : inventoryStatus === "FAILED" ? "red"
        : inventoryStatus === "STALE" ? "yellow" : "gray";
  const metricAvailable = (key: string) => Boolean(data?.metric_availability?.[key]);
  const latestRun = monitorRuns?.items?.[0];
  const activeRunId = monitorStatus?.worker_alive ? monitorStatus.current_run_id : null;
  const staleRunningRuns = (monitorRuns?.items || []).filter(
    (run) => String(run.status || "").toLowerCase() === "stale"
      || (String(run.status || "").toLowerCase() === "running" && run.run_id !== activeRunId),
  );
  const lastCompletedRun = (monitorRuns?.items || []).find((run) =>
    ["success", "completed"].includes(String(run.status || "").toLowerCase()),
  );
  const completedScans = monitorRuns?.summary?.completed ?? (monitorRuns ? monitorRuns.items.filter((run) =>
    ["success", "completed"].includes(String(run.status || "").toLowerCase()),
  ).length : null);
  const failedScans = monitorRuns?.summary?.failed ?? (monitorRuns ? monitorRuns.items.filter((run) =>
    String(run.status || "").toLowerCase() === "failed",
  ).length : null);
  const riskSource = data?.data_sources.find((source) => source.key === "risk");
  const recentRuns = monitorRuns?.items.slice(0, 5) || [];
  const recentAlerts = alertSummary?.recent || [];
  const riskEvents = riskSource?.last_modified ? [{
    title: "Risk assessment CSV last modified",
    timestamp: riskSource.last_modified,
    status: riskSource.stale ? "snapshot stale" : "source file",
  }] : [];
  const alertEvents = (alertHistory?.items || []).slice(0, 5).map((item) => ({
    title: String(item.message || item.action || item.event || "Alert record updated"),
    timestamp: activityTimestamp(item),
    status: String(item.action || item.status || "alert history"),
  }));
  const activityItems = [
    ...recentRuns.map((run) => {
      const stale = String(run.status || "").toLowerCase() === "running" && run.run_id !== activeRunId;
      return {
        title: `Monitoring run ${run.run_id || "unknown"}`,
        timestamp: String(run.ended_at || run.started_at || run.created_at || ""),
        status: stale ? "stale manifest · incomplete" : String(run.status || "unknown"),
      };
    }),
    ...riskEvents,
    ...alertEvents,
  ].filter((item) => item.timestamp).sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)).slice(0, 8);

  return (
    <div>
      <PageHeader
        title="Security Operations Overview"
        description="Evidence-based BYOVD research dashboard. Metrics use project outputs and stored monitoring records; the dashboard is read-only."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm hover:bg-white/5 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh
            </button>
            <button
              onClick={() => void scanNow()}
              disabled={scanStarting || inventory?.scan_status === "running" || inventory?.scan_status === "unsupported"}
              className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm text-white hover:bg-primary/90 disabled:opacity-60"
            >
              <Play className="h-4 w-4" />{scanStarting ? "Starting..." : "Scan Now"}
            </button>
          </div>
        }
      />

      {loading && !data && <LoadingState label="Loading overview and operational records..." />}
      {overviewError && <ErrorState message={overviewError} onRetry={() => void load()} />}

      {data && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
              <CardTitle>Dashboard Data Snapshot</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={data.dashboard_data_source === "device_inventory" ? "green" : data.dashboard_data_source === "monitoring" ? "green" : "gray"}>
                  {data.dashboard_data_source === "device_inventory" ? "Latest device inventory" : data.dashboard_data_source === "monitoring" ? "Isolated monitoring run" : "Canonical research data"}
                </Badge>
                <span className="text-xs text-muted">Dashboard refreshed {formatDate(data.last_refreshed)}</span>
              </div>
            </CardHeader>
            <CardContent>
              {data.monitoring_run ? (
                <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
                  <div><div className="text-xs text-muted">Dashboard run ID</div><div className="break-all font-mono text-slate-200">{data.monitoring_run.run_id || "—"}</div></div>
                  <div><div className="text-xs text-muted">Analysis execution time</div><div className="text-slate-200">{formatDate(data.monitoring_run.scan_time)}</div></div>
                  <div><div className="text-xs text-muted">Platform</div><div className="text-slate-200">{data.monitoring_run.platform || "—"}</div></div>
                  <div><div className="text-xs text-muted">Snapshot run status</div><div className="text-slate-200">{data.monitoring_run.status || "—"}</div></div>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  {data.dashboard_data_message || "No complete successful monitoring run is selected. Canonical research CSVs are used; dashboard refresh time is not an analysis execution time."}
                </p>
              )}
              {data.dashboard_data_message && data.monitoring_run && <p className="mt-3 text-xs text-amber-200">{data.dashboard_data_message}</p>}
              {data.dashboard_data_source === "device_inventory" && (
                <div className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
                  <div><div className="text-xs text-muted">Latest successful scan</div><div className="text-slate-200">{formatDate(data.last_refreshed)}</div></div>
                  <div><div className="text-xs text-muted">Current scan status</div><div className="text-slate-200">{data.latest_monitoring_run?.status || data.monitoring_run?.status || "unknown"}</div></div>
                  <div><div className="text-xs text-muted">Latest analysis status</div><div className="text-slate-200">{data.latest_analysis_attempt?.status || data.latest_analysis_run?.status || "not analyzed"}</div></div>
                  <div><div className="text-xs text-muted">Device</div><div className="text-slate-200">{data.monitoring_run?.hostname || "?"}</div></div>
                </div>
              )}
              {!data.monitoring_run && data.latest_monitoring_run && (
                <p className="mt-3 text-xs text-muted">
                  Latest scan attempt: <span className="font-mono text-slate-300">{data.latest_monitoring_run.run_id || "—"}</span>
                  {" · "}{data.latest_monitoring_run.status || "unknown"}{" · "}{formatDate(data.latest_monitoring_run.scan_time)}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
              <CardTitle>Current Device Inventory</CardTitle>
              <Badge tone={inventoryStatusTone}>{inventoryStatus}</Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              {scanError && <p role="alert" className="rounded border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-200">{scanError}</p>}
              {inventory?.error && <p role="alert" className="rounded border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-200">{inventory.error}</p>}
              {inventory?.device ? (
                <>
                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
                    <div><div className="text-xs text-muted">Device</div><div className="text-slate-200">{inventory.device.hostname}</div></div>
                    <div><div className="text-xs text-muted">Windows version / build</div><div className="text-slate-200">{inventory.device.windows_version} · {inventory.device.windows_build || "Unavailable"}</div></div>
                    <div><div className="text-xs text-muted">Last successful inventory</div><div className="text-slate-200">{formatDate(inventory.last_successful_scan_at)}</div></div>
                    <div><div className="text-xs text-muted">Current scan ID</div><div className="break-all font-mono text-slate-200">{inventory.current_scan_id || inventory.latest_attempt?.run_id || "—"}</div></div>
                  </div>
                  {inventory.scan_status === "running" && (
                    <p className="text-sm text-sky-200">
                      {inventory.latest_attempt?.current_stage
                        ? `Stage: ${inventory.latest_attempt.current_stage.replace(/_/g, " ")}`
                        : "Driver discovery is starting."}
                      {" · "}{inventory.latest_attempt?.progress?.drivers_processed ?? 0}
                      {inventory.latest_attempt?.progress?.drivers_total != null
                        ? ` / ${inventory.latest_attempt.progress.drivers_total} drivers processed`
                        : " drivers processed"}
                    </p>
                  )}
                  {pipelineStatus === "running" && (
                    <p className="text-sm text-sky-200">
                      Analysis stage: {inventory.latest_attempt?.analysis_pipeline?.current_stage?.replace(/_/g, " ") || "starting"}
                      {" · "}Inventory scan: <span className="font-mono">{inventory.latest_attempt?.analysis_pipeline?.inventory_scan_id || inventory.latest_attempt?.run_id}</span>
                    </p>
                  )}
                  {pipelineStatus === "failed" && inventory.latest_attempt?.analysis_pipeline?.error && (
                    <p role="alert" className="text-sm text-red-200">{inventory.latest_attempt.analysis_pipeline.error}</p>
                  )}
                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                    <span>Discovered: {inventory.available ? countText(inventory.summary.total) : "Unavailable"}</span>
                    <span>Running: {inventory.available ? countText(inventory.summary.running) : "Unavailable"}</span>
                    <span>Stopped: {inventory.available ? countText(inventory.summary.stopped) : "Unavailable"}</span>
                    <span>SHA256 available: {inventory.available ? countText(inventory.summary.hashes_available) : "Unavailable"}</span>
                    <span>Missing SHA256: {inventory.available ? countText(inventory.summary.hashes_missing) : "Unavailable"}</span>
                    <span>Missing paths: {inventory.available ? countText(inventory.summary.missing_paths) : "Unavailable"}</span>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted">Current Windows device inventory is unavailable on this backend host.</p>
              )}
              <Link href="/drivers" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
                Open Driver Inventory <ArrowUpRight className="h-4 w-4" />
              </Link>
            </CardContent>
          </Card>

          {data.warnings.length > 0 && (
            <div className="space-y-2">
              {data.warnings.slice(0, 8).map((warning, index) => (
                <div key={`${warning.code}-${index}`} className={`rounded-md border px-4 py-3 text-sm ${warning.level === "error" ? "border-red-500/30 bg-red-500/5 text-red-200" : warning.level === "warning" ? "border-amber-500/30 bg-amber-500/5 text-amber-100" : "border-sky-500/30 bg-sky-500/5 text-sky-100"}`}>
                  <span className="mr-2 font-medium">[{warning.code}]</span>{warning.message}
                </div>
              ))}
            </div>
          )}

          <section aria-label="Overview metrics">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Key Metrics</h2>
              <span className="text-xs text-muted">Unavailable sources are not reported as zero.</span>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <StatCard title="Discovered Drivers" value={countText(kpis?.total_discovered_drivers, metricAvailable("total_discovered_drivers"))} icon={HardDrive} tone="blue" subtitle="Driver inventory records" />
              <StatCard title="Running Drivers" value={countText(kpis?.running_drivers, metricAvailable("running_drivers"))} icon={Play} tone="green" subtitle="Reported by the inventory scan" />
              <StatCard title="Stopped Drivers" value={countText(kpis?.stopped_drivers, metricAvailable("stopped_drivers"))} icon={Square} tone="gray" subtitle="Reported by the inventory scan" />
              <StatCard title="Missing Paths" value={countText(kpis?.drivers_with_missing_files, metricAvailable("drivers_with_missing_files"))} icon={FileWarning} tone="yellow" subtitle="Paths without a readable driver file" />
              <StatCard title="Valid SHA256" value={countText(kpis?.drivers_with_valid_sha256, metricAvailable("drivers_with_valid_sha256"))} icon={Hash} tone="blue" subtitle="Hash-based evidence available" />
              <StatCard title="Missing / Invalid SHA256" value={countText(kpis?.drivers_with_missing_or_invalid_sha256, metricAvailable("drivers_with_missing_or_invalid_sha256"))} icon={FileWarning} tone="yellow" subtitle="Hash joins are limited" />
              <StatCard title="Blocklist Hash Matches" value={countText(kpis?.potential_blocklist_matches, metricAvailable("potential_blocklist_matches"))} icon={ShieldAlert} tone="gray" subtitle="Potential hash matches; verify evidence" />
              <StatCard title="NVD Candidate CVE Rows" value={countText(kpis?.nvd_candidate_records, metricAvailable("nvd_candidate_records"))} icon={Bug} tone="yellow" subtitle="CVE_ID present; not confirmed vulnerable" />
              <StatCard title="CVE Evidence Records" value={countText(kpis?.cve_evidence_records, metricAvailable("cve_evidence_records"))} icon={Database} tone="blue" subtitle="NVD evidence stage output" />
              <StatCard title="Driver-Level Evidence" value={countText(kpis?.driver_level_evidence_records, metricAvailable("driver_level_evidence_records"))} icon={Bug} tone="blue" subtitle="Assessment records; review status applies" />
              <StatCard title="Drivers Requiring Investigation" value={countText(kpis?.drivers_requiring_investigation, metricAvailable("drivers_requiring_investigation"))} icon={AlertTriangle} tone="yellow" subtitle="Risk category is prioritization, not confirmation" />
              <StatCard title="Open Critical / High Alerts" value={countText(alertSummary?.critical_high_open, Boolean(alertSummary?.available && !sectionErrors.alertSummary))} icon={Bell} tone={alertSummary?.critical_high_open ? "red" : "gray"} subtitle={sectionErrors.alertSummary || (alertSummary?.available === false ? "Alert store unavailable" : "Persisted open alerts")} />
              <StatCard title="Completed Monitoring Scans" value={countText(completedScans, Boolean(monitorRuns && !sectionErrors.monitorRuns))} icon={Activity} tone="blue" subtitle={sectionErrors.monitorRuns || "Completed run manifests"} />
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
                <CardTitle>Risk Assessment Overview</CardTitle>
                <div className="flex flex-wrap items-start gap-3">
                  <RefreshControl
                    label="Refresh Risk Data"
                    busy={refreshingSection !== null}
                    onRefresh={() => void runSectionRefresh("risk", () => refreshCsvOverview("risk"))}
                    feedback={refreshFeedback.risk}
                  />
                  <Link href="/risk-assessment" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">Full assessment <ArrowUpRight className="h-4 w-4" /></Link>
                </div>
              </CardHeader>
              <CardContent>
                {data.risk_distribution.available ? (
                  <>
                    <SimpleBarChart data={data.risk_distribution.categories} color="#38BDF8" />
                    <p className="mt-2 text-xs text-muted">{data.risk_distribution.note}</p>
                    <p className="mt-1 text-xs text-muted">
                      {countText(data.risk_distribution.record_count)} risk records. Incomplete evidence and no direct risk signal remain distinct outcomes.
                    </p>
                  </>
                ) : <EmptyState message="Risk assessment source is unavailable; category counts cannot be calculated." />}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
                <CardTitle>CVE Evidence Pipeline</CardTitle>
                <RefreshControl
                  label="Refresh Evidence Data"
                  busy={refreshingSection !== null}
                  onRefresh={() => void runSectionRefresh("evidence", () => refreshCsvOverview("evidence"))}
                  feedback={refreshFeedback.evidence}
                />
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-muted">Reconciliation:</span>
                  <Badge tone={data.cve_pipeline.reconciliation.status === "reconciled" ? "green" : data.cve_pipeline.reconciliation.status === "discrepancy" ? "red" : "yellow"}>
                    {data.cve_pipeline.reconciliation.status}
                  </Badge>
                </div>
                {data.cve_pipeline.reconciliation.warnings.map((warning) => (
                  <p key={warning} className="rounded border border-amber-500/30 bg-amber-500/5 p-2 text-xs text-amber-100">{warning}</p>
                ))}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {data.cve_pipeline.stages.map((stage) => (
                    <div key={stage.key} className="min-w-0 rounded-md border border-border/70 bg-background/30 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-medium text-slate-200">{stage.label}</div>
                        {stageBadge(stage)}
                      </div>
                      <div className="mt-2 truncate font-mono text-[11px] text-muted">{stage.source_file || "No dedicated source file"}</div>
                      {stage.note && <p className="mt-2 text-xs leading-relaxed text-muted">{stage.note}</p>}
                      {Object.keys(stage.status_counts).length > 0 && (
                        <details className="mt-2 text-xs">
                          <summary className="cursor-pointer text-primary">Processing outcomes</summary>
                          <ul className="mt-2 space-y-1 text-muted">
                            {Object.entries(stage.status_counts).map(([status, count]) => (
                              <li key={status} className="flex justify-between gap-3"><span className="break-all">{status}</span><span>{countText(count)}</span></li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>
                  ))}
                </div>
                <div className="space-y-2 border-t border-border/70 pt-3">
                  {data.cve_pipeline.reconciliation.checks.map((check) => (
                    <div key={check.name} className="flex flex-col gap-1 text-xs sm:flex-row sm:items-start sm:justify-between">
                      <span className="text-slate-300">{check.name}</span>
                      <span className={check.status === "matched" ? "text-emerald-300" : check.status === "discrepancy" ? "text-red-300" : "text-amber-200"}>
                        {check.status}: {check.details}
                      </span>
                    </div>
                  ))}
                  <p className="text-xs text-muted">{data.cve_pipeline.reconciliation.interpretation}</p>
                </div>
                <div className="flex flex-wrap gap-4 border-t border-border/70 pt-3">
                  <Link href="/cve-analysis" className="text-sm text-primary hover:underline">NVD / CVE Analysis →</Link>
                  <Link href="/driver-evidence" className="text-sm text-primary hover:underline">Driver Evidence →</Link>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle>Microsoft Blocklist Overview</CardTitle>
                <Link href="/blocklist" className="text-sm text-primary hover:underline">Open analysis →</Link>
              </CardHeader>
              <CardContent>
                {data.blocklist_overview.available ? (
                  <>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div><p className="text-xs text-muted">Drivers analysed</p><p className="mt-1 text-xl font-semibold">{countText(data.blocklist_overview.drivers_analyzed)}</p></div>
                      <div><p className="text-xs text-muted">Potential hash matches</p><p className="mt-1 text-xl font-semibold">{countText(data.blocklist_overview.potential_hash_matches)}</p></div>
                      <div><p className="text-xs text-muted">No-match records</p><p className="mt-1 text-xl font-semibold">{countText(data.blocklist_overview.no_match_records)}</p></div>
                      <div><p className="text-xs text-muted">Missing / invalid hashes</p><p className="mt-1 text-xl font-semibold">{countText(data.blocklist_overview.missing_or_invalid_hashes)}</p></div>
                    </div>
                    <p className="mt-4 text-xs text-muted">Total rules available: {data.blocklist_overview.hash_rules_available ? countText(data.blocklist_overview.hash_rules_count) : "not reported by the results CSV"}.</p>
                    <p className="mt-1 text-xs text-amber-100">{data.blocklist_overview.interpretation}</p>
                  </>
                ) : <EmptyState message="Blocklist analysis source is unavailable; no-match and match counts cannot be calculated." />}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
                <CardTitle>Monitoring Overview</CardTitle>
                <div className="flex flex-wrap items-start gap-3">
                  <RefreshControl
                    label="Refresh Monitoring Status"
                    busy={refreshingSection !== null}
                    onRefresh={() => void runSectionRefresh("monitoring", refreshMonitoring)}
                    feedback={refreshFeedback.monitoring}
                  />
                  <Link href="/monitoring" className="text-sm text-primary hover:underline">Monitoring page →</Link>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {sectionErrors.monitorStatus && <p className="text-sm text-red-200">Monitoring status unavailable: {sectionErrors.monitorStatus}</p>}
                {sectionErrors.monitorRuns && <p className="text-sm text-red-200">Run history unavailable: {sectionErrors.monitorRuns}</p>}
                {monitorStatus && (
                  <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                    <div><p className="text-xs text-muted">Scheduler</p><p className="mt-1 text-slate-200">{monitorStatus.state}</p></div>
                    <div><p className="text-xs text-muted">Interval</p><p className="mt-1 text-slate-200">{monitorStatus.interval_seconds}s</p></div>
                    <div><p className="text-xs text-muted">Live worker</p><p className="mt-1 text-slate-200">{monitorStatus.worker_alive ? "Active" : "Not active"}</p></div>
                    <div><p className="text-xs text-muted">Current active run</p><p className="mt-1 break-all font-mono text-xs text-slate-200">{activeRunId || "None"}</p></div>
                    <div><p className="text-xs text-muted">Last completed scan</p><p className="mt-1 text-slate-200">{lastCompletedRun ? formatDate(lastCompletedRun.ended_at || lastCompletedRun.started_at) : "Unavailable"}</p></div>
                    <div><p className="text-xs text-muted">Most recent run result</p><p className="mt-1 text-slate-200">{latestRun ? (String(latestRun.status).toLowerCase() === "stale" || (String(latestRun.status).toLowerCase() === "running" && !activeRunId) ? "Previous scan incomplete" : latestRun.status) : "No run records"}</p></div>
                    <div><p className="text-xs text-muted">Completed scans</p><p className="mt-1 text-slate-200">{countText(completedScans, Boolean(monitorRuns))}</p></div>
                    <div><p className="text-xs text-muted">Failed scans</p><p className="mt-1 text-slate-200">{countText(failedScans, Boolean(monitorRuns))}</p></div>
                    <div><p className="text-xs text-muted">Stale running manifests</p><p className="mt-1 text-amber-200">{monitorRuns ? staleRunningRuns.length : "Unavailable"}</p></div>
                  </div>
                )}
                {monitorStatus?.last_error && <p className="rounded border border-amber-500/30 bg-amber-500/5 p-2 text-xs text-amber-100">{monitorStatus.last_error}</p>}
                {staleRunningRuns.length > 0 && <p className="text-xs text-amber-100">Manifest status says running, but no live worker is reported. These records are shown as stale/incomplete, not active scans.</p>}
                {data.latest_monitoring_run && data.latest_monitoring_run.status && !["success", "completed"].includes(data.latest_monitoring_run.status.toLowerCase()) && (
                  <p className="text-xs text-amber-100">Latest attempt is {data.latest_monitoring_run.status}; the dashboard does not present it as a completed scan.</p>
                )}
                <div className="border-t border-border/70 pt-3">
                  <h3 className="mb-2 text-sm font-medium">Recent scan history</h3>
                  {recentRuns.length ? (
                    <ul className="space-y-2">
                      {recentRuns.slice(0, 4).map((run, index) => {
                        const stale = String(run.status || "").toLowerCase() === "running" && run.run_id !== activeRunId;
                        return <li key={run.run_id || index} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono text-slate-300">{run.run_id || "unknown run"}</span>
                          <span className="text-muted">{formatDate(run.ended_at || run.started_at || run.created_at)}</span>
                          <Badge tone={stale ? "yellow" : run.status === "success" ? "green" : run.status === "failed" ? "red" : "gray"}>{stale ? "stale / incomplete" : run.status || "unknown"}</Badge>
                        </li>;
                      })}
                    </ul>
                  ) : !sectionErrors.monitorRuns ? <EmptyState message="No monitoring run records are available." /> : null}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
                <CardTitle>Alerts & Notifications</CardTitle>
                <div className="flex flex-wrap items-start gap-3">
                  <RefreshControl
                    label="Refresh Alerts"
                    busy={refreshingSection !== null}
                    onRefresh={() => void runSectionRefresh("alerts", refreshAlerts)}
                    feedback={refreshFeedback.alerts}
                  />
                  <Link href="/alerts" className="text-sm text-primary hover:underline">Open alerts →</Link>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {sectionErrors.alertSummary && <p className="text-sm text-red-200">Alert summary unavailable: {sectionErrors.alertSummary}</p>}
                {alertSummary?.available === false && <p className="text-sm text-red-200">{alertSummary.error || "Alert storage is unavailable."}</p>}
                {alertSummary?.available && (
                  <>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                      <div><p className="text-xs text-muted">Open critical</p><p className="mt-1 text-lg font-semibold">{countText(alertSummary.open_critical)}</p></div>
                      <div><p className="text-xs text-muted">Open high</p><p className="mt-1 text-lg font-semibold">{countText(alertSummary.open_high)}</p></div>
                      <div><p className="text-xs text-muted">Needs review</p><p className="mt-1 text-lg font-semibold">{countText(alertSummary.requiring_analyst_review)}</p></div>
                      <div><p className="text-xs text-muted">Unread</p><p className="mt-1 text-lg font-semibold">{countText(alertSummary.unread)}</p></div>
                      <div><p className="text-xs text-muted">Resolved</p><p className="mt-1 text-lg font-semibold">{countText(alertSummary.by_status.resolved || 0)}</p></div>
                    </div>
                    <div className="border-t border-border/70 pt-3">
                      <h3 className="mb-2 text-sm font-medium">Most recent alert records</h3>
                      {recentAlerts.length ? (
                        <ul className="space-y-2">
                          {recentAlerts.slice(0, 5).map((alert) => (
                            <li key={alert.alert_id} className="flex flex-col gap-1 rounded border border-border/60 p-2 text-xs sm:flex-row sm:items-center sm:justify-between">
                              <span className="font-medium text-slate-200">{alert.title}</span>
                              <span className="flex items-center gap-2 text-muted"><span>{alert.severity} · {alert.status}</span><span>{formatDate(alert.last_detected_at)}</span></span>
                            </li>
                          ))}
                        </ul>
                      ) : <EmptyState message="No alert records are currently stored." />}
                    </div>
                  </>
                )}
                {sectionErrors.alertHistory && <p className="text-xs text-amber-100">Alert change history unavailable: {sectionErrors.alertHistory}</p>}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Recent Activity</CardTitle></CardHeader>
              <CardContent>
                {activityItems.length ? (
                  <ul className="space-y-3">
                    {activityItems.map((item, index) => (
                      <li key={`${item.title}-${item.timestamp}-${index}`} className="flex items-start gap-3 border-b border-border/50 pb-3 last:border-0">
                        <History className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-slate-200">{item.title}</p>
                          <p className="mt-1 text-xs text-muted">{formatDate(item.timestamp)} · {item.status}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : <EmptyState message="No monitoring, risk-file, or alert-change activity is available." />}
                <p className="mt-3 border-t border-border/70 pt-3 text-xs text-muted">
                  Report generation history is not currently persisted by the backend. Risk activity uses the CSV file modification time, not an inferred execution time.
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Research Context</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div><h3 className="mb-2 text-sm font-medium">Driver state</h3><DonutChart data={data.charts.driver_state || []} name="State" /></div>
                <div><h3 className="mb-2 text-sm font-medium">Signature status</h3><DonutChart data={data.charts.signature_status || []} name="Signature" /></div>
                <div><h3 className="mb-2 text-sm font-medium">Unique NVD CVE severity</h3><DonutChart data={data.charts.cve_severity_unique || []} name="Severity" /></div>
                <div><h3 className="mb-2 text-sm font-medium">Blocklist result status</h3><SimpleBarChart data={(data.charts.blocklist_status || []).slice(0, 8)} color="#F59E0B" /></div>
                <p className="text-xs text-muted sm:col-span-2">
                  {countText(kpis?.total_unique_cves, metricAvailable("nvd_candidate_records"))} distinct CVE IDs are present in NVD results; {countText(kpis?.total_cve_records, metricAvailable("nvd_candidate_records"))} total NVD result rows include no-match and unsearched records. These are not confirmed vulnerabilities.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
                <CardTitle>Data Source Health & Freshness</CardTitle>
                <RefreshControl
                  label="Reload CSV Data"
                  busy={refreshingSection !== null}
                  onRefresh={() => void runSectionRefresh("sources", () => refreshCsvOverview("sources"))}
                  feedback={refreshFeedback.sources}
                />
              </CardHeader>
              <CardContent>
                {data.dashboard_data_message && <p className="mb-3 rounded border border-amber-500/30 bg-amber-500/5 p-2 text-xs text-amber-100">Incomplete or unavailable scan data: {data.dashboard_data_message}</p>}
                <div className="overflow-x-auto">
                  <table className="min-w-[760px] w-full text-left text-xs">
                    <thead className="text-muted"><tr className="border-b border-border">
                      <th className="py-2 pr-3">Source file</th><th className="py-2 pr-3">Availability</th><th className="py-2 pr-3">Records</th><th className="py-2 pr-3">Health details</th><th className="py-2 pr-3">Last modified</th><th className="py-2">Analysis execution</th>
                    </tr></thead>
                    <tbody className="divide-y divide-border/60">
                      {data.data_sources.map((source) => {
                        const status = sourceHealthPresentation(source);
                        return <tr key={source.key}>
                          <td className="py-2 pr-3"><div className="font-medium text-slate-200">{source.filename || source.label}</div><div className="text-muted">{source.label}</div></td>
                          <td className="py-2 pr-3"><Badge tone={status.tone}>{status.label}</Badge>{source.error && <div className="mt-1 max-w-48 text-[10px] text-amber-100">{source.error}</div>}</td>
                          <td className="py-2 pr-3 text-muted">{source.available ? countText(source.row_count) : "Unavailable"}</td>
                          <td className={`py-2 pr-3 ${source.health_state === "AVAILABLE_EMPTY" ? "text-sky-200" : "text-muted"}`}>{status.message}</td>
                          <td className="py-2 pr-3 whitespace-nowrap text-muted">{formatDate(source.last_modified)}</td>
                          <td className="py-2 whitespace-nowrap text-muted">{source.analysis_executed_at ? formatDate(source.analysis_executed_at) : "Not recorded"}</td>
                        </tr>;
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs text-muted">Available empty outputs are shown as zero records. Missing, unreadable, invalid, stale, and incomplete sources are shown as distinct states. A source is stale when it has not been updated in 30 days.</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Quick Navigation</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {QUICK_LINKS.map((item) => (
                <Link key={item.href} href={item.href} className="flex items-center justify-between rounded-md border border-border/70 px-3 py-2 text-sm text-slate-200 hover:border-primary/50 hover:bg-white/5">
                  {item.label}<ArrowUpRight className="h-4 w-4 text-muted" />
                </Link>
              ))}
            </CardContent>
          </Card>

          <p className="text-xs text-muted">
            No blocklist match or direct risk signal is not proof of safety. NVD keyword candidates and product-level CVE matches require evidence review; this dashboard does not execute drivers or remediate systems.
          </p>
        </div>
      )}
    </div>
  );
}
