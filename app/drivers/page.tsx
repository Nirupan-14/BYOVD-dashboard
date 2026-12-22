"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, preferredSourceScope } from "@/lib/api";
import type { DriverInventoryPageResponse } from "@/lib/types";
import { PageHeader } from "@/components/dashboard/page-header";
import { LoadingState, ErrorState, EmptyState } from "@/components/dashboard/states";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge, statusTone } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { StatCard } from "@/components/dashboard/stat-card";
import { shortHash } from "@/lib/utils";
import { AlertTriangle, Download, FileWarning, HardDrive, Hash, Play, RefreshCw, Square } from "lucide-react";

type Row = Record<string, string>;

function displayDate(value: string | null | undefined): string {
  if (!value) return "Never";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The request failed unexpectedly.";
}

export default function DriversPage() {
  const [data, setData] = useState<DriverInventoryPageResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [cancelRequested, setCancelRequested] = useState(false);
  const scanInFlight = useRef(false);
  const [q, setQ] = useState(""); const [state, setState] = useState(""); const [signature, setSignature] = useState(""); const [company, setCompany] = useState("");
  const [page, setPage] = useState(1); const [sortBy, setSortBy] = useState("Name"); const [sortDir, setSortDir] = useState<"asc"|"desc">("asc");

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try { setData(await api.drivers({ q, state, signature, company, page, page_size: 25, sort_by: sortBy, sort_dir: sortDir, source: preferredSourceScope() })); }
    catch (error) { setErr(errorMessage(error)); }
    finally { setLoading(false); }
  }, [q, state, signature, company, page, sortBy, sortDir]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const pipelineRunning = data?.latest_attempt?.analysis_pipeline?.status === "running";
    if ((!scanning && data?.scan_status !== "running" && !pipelineRunning) || loading) return;
    const timer = window.setTimeout(() => { void load(); }, 1000);
    return () => window.clearTimeout(timer);
  }, [data?.scan_status, data?.latest_attempt?.analysis_pipeline?.status, scanning, loading, load]);
  useEffect(() => {
    if (data?.scan_status !== "running") setCancelRequested(false);
  }, [data?.scan_status]);

  const refresh = async () => {
    setScanError(null);
    await load();
  };

  const scanNow = async () => {
    if (scanInFlight.current) return;
    scanInFlight.current = true;
    setScanning(true);
    setCancelRequested(false);
    setScanError(null);
    try {
      await api.scanDrivers();
      setScanError(null);
    } catch (error) {
      setScanError(errorMessage(error));
      await load();
      return;
    } finally {
      setScanning(false);
      scanInFlight.current = false;
    }
    await load();
  };

  const cancelScan = async () => {
    if (!data || data.scan_status !== "running" || cancelRequested) return;
    setCancelRequested(true);
    setScanError(null);
    try {
      await api.cancelDriverScan(data.current_scan_id || undefined);
      await load();
    } catch (error) {
      setCancelRequested(false);
      setScanError(errorMessage(error));
    }
  };

  const onSort = (key: string) => { if (sortBy === key) setSortDir(d => d === "asc" ? "desc" : "asc"); else { setSortBy(key); setSortDir("asc"); } setPage(1); };

  const cols: Column<Row>[] = [
    { key: "Name", header: "Driver Name", sortable: true, render: (r) => {
      const id = (r.SHA256 || r.Name || "").trim();
      return <Link href={`/driver-details/${encodeURIComponent(id)}`} className="text-primary hover:underline font-medium">{r.Name || "—"}</Link>;
    }},
    { key: "DisplayName", header: "Display Name", sortable: true },
    { key: "State", header: "State", sortable: true, render: (r) => <Badge tone={statusTone(r.State)}>{r.State || "—"}</Badge> },
    { key: "StartMode", header: "Start Mode", sortable: true },
    { key: "CompanyName", header: "Company", sortable: true },
    { key: "FileVersion", header: "File Version" },
    { key: "SHA256", header: "SHA256", render: (r) => <span className="font-mono text-xs text-slate-300" title={r.SHA256}>{shortHash(r.SHA256)}</span> },
    { key: "SignatureStatus", header: "Signature Status", sortable: true, render: (r) => <Badge tone={statusTone(r.SignatureStatus)}>{r.SignatureStatus || "—"}</Badge> },
    { key: "MetadataError", header: "Metadata Issues", render: (r) => <span className="block max-w-[18rem] truncate text-xs text-amber-200" title={r.MetadataError}>{r.MetadataError || "—"}</span> },
    { key: "ResolvedPath", header: "Driver Path", render: (r) => {
      const path = r.ResolvedPath || r.PathName || "";
      return <span className="block max-w-[28rem] truncate font-mono text-xs" title={path}>{path || "—"}</span>;
    }},
  ];

  const summary = data?.summary;
  const device = data?.device;
  const attempt = data?.latest_attempt;
  const progress = attempt?.progress;
  const progressTotal = progress?.drivers_total ?? attempt?.drivers_discovered ?? null;
  const progressProcessed = progress?.drivers_processed ?? 0;
  const metadataErrors = progress?.metadata_errors ?? attempt?.metadata?.metadata_errors ?? 0;
  const metadataSuccessful = progress?.metadata_successful ?? attempt?.metadata?.metadata_successful ?? 0;
  const progressPercent = progressTotal && progressTotal > 0
    ? Math.min(100, Math.round((progressProcessed / progressTotal) * 100))
    : null;
  const serverScanRunning = data?.scan_status === "running";
  const pipeline = attempt?.analysis_pipeline;
  const analysisInProgress = pipeline?.status === "running";
  const scanInProgress = scanning || serverScanRunning || analysisInProgress;
  const projectCsv = data?.source_scope === "project_csv";
  const emptyMessage = projectCsv
    ? "The canonical driver CSV snapshot contains no inventory records."
    : serverScanRunning
    ? "A Windows driver scan is running. Results will appear when discovery and metadata collection complete."
    : data?.scan_status === "unsupported"
    ? "Windows driver discovery is unavailable on this backend host."
    : data?.scan_status === "not_scanned"
      ? "No completed scan exists for this Windows device yet. Select Scan Now to discover its system drivers."
      : data?.scan_status === "failed" && !data.last_successful_scan_at
        ? "No successful scan is available. Resolve the scan error and try again."
        : "The latest completed scan found no system driver records.";

  return (
    <div>
      <PageHeader title="Driver Inventory" description={projectCsv ? "Canonical project CSV snapshot. These records are research outputs, not a Windows device scan." : "Read-only inventory discovered on the Windows device running this backend. Scans are stored separately for each device."}
        actions={<div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-border bg-card hover:bg-white/5 text-sm disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${loading && !scanInProgress ? "animate-spin" : ""}`} />Refresh
          </button>
          <button type="button" onClick={() => void scanNow()} disabled={loading || scanInProgress || projectCsv || data?.scan_status === "unsupported"} className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-primary text-white hover:bg-primary/90 text-sm disabled:opacity-50">
            <Play className="h-4 w-4" />Scan Now
          </button>
          {scanInProgress && <button type="button" onClick={() => void cancelScan()} disabled={!serverScanRunning || cancelRequested} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-red-500/30 bg-red-500/10 text-red-100 text-sm disabled:opacity-50">
            <Square className="h-4 w-4" />{cancelRequested ? "Cancel requested..." : "Cancel Scan"}
          </button>}
          <a href={api.driverInventoryExportUrl(data?.source_scope === "project_csv" ? "project_csv" : "current_device")} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-border bg-card hover:bg-white/5 text-sm"><Download className="h-4 w-4" />Export CSV</a>
        </div>} />

      {projectCsv && <div role="status" className="mb-4 rounded-lg border border-sky-500/30 bg-sky-500/5 p-4 text-sm text-sky-100">
        Showing canonical CSV data from {data?.source_file || "the project snapshot"}. Windows scan controls are unavailable for this source.
      </div>}
      {device && <Card className="mb-4">
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <HardDrive className="mt-1 h-5 w-5 shrink-0 text-sky-400" />
            <div>
              <p className="text-sm font-semibold text-text">{device.hostname}</p>
              <p className="mt-1 text-xs text-muted">{device.windows_version || "Windows"} {device.windows_version_number ? `(${device.windows_version_number})` : ""} · Build {device.windows_build || "Unknown"} · {device.architecture || "Architecture unavailable"}</p>
            </div>
          </div>
          <div className="text-xs text-muted md:text-right">
            <p>Last successful scan: <span className="text-text">{displayDate(data?.last_successful_scan_at)}</span></p>
            <p className="mt-1">Latest attempt: <span className="text-text">{data?.latest_attempt?.status || "Not scanned"}</span>{data?.latest_attempt && ` · ${displayDate(data.latest_attempt.completed_at || data.latest_attempt.started_at)}`}</p>
          </div>
        </CardContent>
      </Card>}

      {data?.error && <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-200">
        <div className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" /><div>
          <p>{data.error}</p>
          {data.last_successful_scan_at && <p className="mt-1 text-xs text-red-200/70">Showing the last successful scan from {displayDate(data.last_successful_scan_at)}; the failed attempt did not replace it.</p>}
        </div></div>
      </div>}
      {scanError && scanError !== data?.error && <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-200">{scanError}</div>}
      {scanInProgress && <Card className="mb-4">
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium text-text"><RefreshCw className="mr-2 inline h-4 w-4 animate-spin" />{attempt?.current_stage ? `Current stage: ${attempt.current_stage.replace(/_/g, " ")}` : "Starting driver scan..."}</p>
            <p className="text-xs text-muted">Duration: {typeof attempt?.duration_seconds === "number" ? `${attempt.duration_seconds.toFixed(1)}s` : "starting"}</p>
          </div>
          <p className="text-sm text-muted">
            {progressTotal === null
              ? "Discovering drivers; the discovered count is not available yet."
              : `${progressProcessed.toLocaleString()} / ${progressTotal.toLocaleString()} drivers processed`}
          </p>
          {progressPercent !== null && <div className="h-2 overflow-hidden rounded bg-white/10" aria-label={`${progressPercent}% of drivers processed`}>
            <div className="h-full bg-primary transition-[width]" style={{ width: `${progressPercent}%` }} />
          </div>}
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
            <span>Discovered: {attempt?.drivers_discovered !== undefined ? attempt.drivers_discovered.toLocaleString() : "not available yet"}</span>
            <span>Processed: {progressProcessed.toLocaleString()}</span>
            <span>Metadata successful: {metadataSuccessful.toLocaleString()}</span>
            <span>Metadata errors: {metadataErrors.toLocaleString()}</span>
          </div>
          {progress?.current_driver && <p className="text-xs text-muted">Last processed: <span className="text-text">{progress.current_driver}</span></p>}
          <p className="text-xs text-muted">The previous successful inventory remains visible until this scan completes successfully.</p>
        </CardContent>
      </Card>}
      {analysisInProgress && <Card className="mb-4">
        <CardContent className="space-y-3 p-4">
          <p className="font-medium text-text"><RefreshCw className="mr-2 inline h-4 w-4 animate-spin" />Analysing inventory scan {pipeline?.inventory_scan_id || attempt?.run_id}</p>
          <p className="text-sm text-muted">Current stage: {pipeline?.current_stage?.replace(/_/g, " ") || "Starting analysis"}. Results are linked to this completed inventory scan.</p>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
            {Object.entries(pipeline?.stages || {}).map(([name, stage]) => (
              <span key={name}>{name.replace(/_/g, " ")}: {stage.status || "pending"}</span>
            ))}
          </div>
        </CardContent>
      </Card>}
      {pipeline?.status === "failed" && pipeline.error && <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-200">
        Automatic analysis failed: {pipeline.error}. The previous successful analysis outputs remain available.
      </div>}
      {attempt?.status === "success" && metadataErrors > 0 && <div role="status" className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-100">
        Scan completed and published with {metadataErrors.toLocaleString()} per-driver metadata error{metadataErrors === 1 ? "" : "s"}. See the Metadata Issues column for affected records.
      </div>}
      {loading && !data && <LoadingState label="Loading this device's latest driver inventory..." />}
      {err && <ErrorState message={err} onRetry={() => void load()} />}

      {summary && <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard title="Total Drivers" value={summary.total.toLocaleString()} icon={HardDrive} />
        <StatCard title="Running" value={summary.running.toLocaleString()} icon={Play} tone="green" />
        <StatCard title="Stopped" value={summary.stopped.toLocaleString()} icon={Square} tone="gray" />
        <StatCard title="Missing Paths" value={summary.missing_paths.toLocaleString()} icon={FileWarning} tone="yellow" />
        <StatCard title="SHA256 Available" value={summary.hashes_available.toLocaleString()} icon={Hash} tone="blue" />
        <StatCard title="Missing SHA256" value={summary.hashes_missing.toLocaleString()} icon={AlertTriangle} tone="yellow" />
      </div>}

      {data && <>
        <div className="grid grid-cols-1 gap-3 mb-4 md:grid-cols-4">
          <input value={q} onChange={e=>{setQ(e.target.value); setPage(1);}} placeholder="Search name/company/path/product/SHA256..." className="md:col-span-2 rounded-md border border-border bg-bg2 px-3 py-2 text-sm outline-none focus:border-primary/50" />
          <select value={state} onChange={e=>{setState(e.target.value); setPage(1);}} className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm"><option value="">All states</option><option>Running</option><option>Stopped</option></select>
          <select value={signature} onChange={e=>{setSignature(e.target.value); setPage(1);}} className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm"><option value="">All signatures</option><option>Valid</option><option>NotSigned</option><option>Unknown</option></select>
        </div>
        <div className="mb-4"><input value={company} onChange={e=>{setCompany(e.target.value); setPage(1);}} placeholder="Filter by company..." className="w-full md:w-72 rounded-md border border-border bg-bg2 px-3 py-2 text-sm outline-none focus:border-primary/50" /></div>
        {data.total === 0
          ? <EmptyState message={emptyMessage} />
          : <DataTable columns={cols} data={data.items as Row[]} page={data.page} totalPages={data.total_pages} total={data.total} onPageChange={setPage} sortBy={sortBy} sortDir={sortDir} onSort={onSort} />}
        <p className="mt-4 text-xs text-muted">Source: {data.data_source}. Discovery and metadata collection read system driver information and files only; they do not load, change, block, or remove drivers.</p>
      </>}
    </div>
  );
}
