"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, LoaderCircle, Play, RefreshCw } from "lucide-react";
import { api, preferredSourceScope } from "@/lib/api";
import type { BlocklistAnalysisRun, BlocklistResponse, BlocklistResult, BlocklistRunsResponse } from "@/lib/types";
import { PageHeader } from "@/components/dashboard/page-header";
import { useDashboardSnapshotRefresh } from "@/components/dashboard/snapshot-watcher";
import { ErrorState, LoadingState } from "@/components/dashboard/states";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge, statusTone } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : "The request failed unexpectedly.";
}

export default function BlocklistPage() {
  const [data, setData] = useState<BlocklistResponse | null>(null);
  const [runs, setRuns] = useState<BlocklistRunsResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [company, setCompany] = useState("");
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState("Name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const [current, history] = await Promise.all([
        api.blocklist({ q, status, company, page, page_size: 25, sort_by: sortBy, sort_dir: sortDir, source: preferredSourceScope() }),
        api.blocklistRuns(10),
      ]);
      setData(current);
      setRuns(history);
    } catch (error) {
      setErr(messageOf(error));
    } finally {
      setLoading(false);
    }
  }, [q, status, company, page, sortBy, sortDir]);

  useEffect(() => { void load(); }, [load]);
  useDashboardSnapshotRefresh(load);

  const onSort = (key: string) => {
    if (sortBy === key) setSortDir((direction) => direction === "asc" ? "desc" : "asc");
    else {
      setSortBy(key);
      setSortDir("asc");
    }
    setPage(1);
  };

  const analyze = async () => {
    setAnalyzing(true);
    setActionError(null);
    try {
      await api.analyzeBlocklist();
    } catch (error) {
      setActionError(messageOf(error));
    } finally {
      await load();
      setAnalyzing(false);
    }
  };

  const columns: Column<BlocklistResult>[] = [
    { key: "Name", header: "Driver name", sortable: true, render: (row) => <span className="font-medium text-text">{row.Name || "—"}</span> },
    { key: "DisplayName", header: "Display name", sortable: true },
    { key: "CompanyName", header: "Company", sortable: true },
    { key: "FileVersion", header: "File version", sortable: true },
    { key: "SHA256", header: "SHA256", render: (row) => <span className="font-mono text-xs">{row.SHA256 || "—"}</span> },
    { key: "SignatureStatus", header: "Signature status", render: (row) => <Badge tone={statusTone(row.SignatureStatus)}>{row.SignatureStatus || "—"}</Badge> },
    { key: "MatchFound", header: "Hash matched", render: (row) => row.MatchFound === "true" ? "Yes" : row.MatchFound === "false" ? "No" : "Unknown" },
    { key: "AnalysisStatus", header: "Analysis status", sortable: true, render: (row) => <Badge tone={statusTone(row.AnalysisStatus)}>{row.AnalysisStatus || "—"}</Badge> },
    { key: "MatchedRuleID", header: "Matched rule ID" },
    { key: "MatchedFriendlyName", header: "Matched friendly name" },
    { key: "DriverPath", header: "Driver path", render: (row) => <span title={row.DriverPath} className="font-mono text-xs">{row.DriverPath || "—"}</span> },
  ];

  const summary = data?.summary;
  const projectCsv = data?.source_scope === "project_csv";
  const device = data?.device;
  const latest = data?.latest_analysis;
  const scan = data?.inventory_scan;
  const canAnalyze = Boolean(device && scan && !analyzing && !projectCsv);
  const canExport = Boolean((latest && data?.is_fresh) || projectCsv);
  const isStale = Boolean(data?.results_inventory_scan_id && scan && data.results_inventory_scan_id !== scan.run_id);
  const previousSuccessIsStale = Boolean(latest && scan && latest.inventory_scan_id !== scan.run_id);
  const metrics: { label: string; value: number; color: string }[] = [
    { label: "Analyzed drivers", value: summary?.total_analyzed ?? 0, color: "text-text" },
    { label: "Hash matches", value: summary?.matches ?? 0, color: "text-red-300" },
    { label: "No matches", value: summary?.no_matches ?? 0, color: "text-text" },
    { label: "Missing/invalid hashes", value: summary?.missing_or_invalid_sha256 ?? 0, color: "text-amber-300" },
    {
      label: "Analysis errors",
      value: data?.analysis_status === "failed"
        ? data.latest_attempt?.summary?.analysis_errors ?? summary?.analysis_errors ?? 0
        : summary?.analysis_errors ?? 0,
      color: "text-red-300",
    },
  ];

  return (
    <div>
      <PageHeader
        title="Microsoft Vulnerable Driver Blocklist"
        description={projectCsv ? "Canonical project CSV snapshot of Microsoft blocklist analysis. Hash matches are evidence only—not confirmation of exploitability or current vulnerability." : "Compare this device’s latest successful Driver Inventory scan with SHA256 deny rules in Microsoft’s enforced policy XML. A hash match is evidence only—not confirmation of exploitability or current vulnerability."}
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading || analyzing}
              className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm hover:bg-white/5 disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" />Refresh
            </button>
            <button
              type="button"
              onClick={() => void analyze()}
              disabled={!canAnalyze}
              className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {analyzing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {analyzing ? "Analyzing…" : "Analyse Blocklist"}
            </button>
            {canExport && (
              <a
                href={api.blocklistExportUrl(data?.source_scope === "project_csv" ? "project_csv" : "current_device")}
                className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm hover:bg-white/5"
              >
                <Download className="h-4 w-4" />Export results
              </a>
            )}
          </div>
        }
      />

      {err && !data && <ErrorState message={err} onRetry={() => void load()} />}
      {err && data && (
        <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          Could not refresh blocklist data: {err}
        </div>
      )}
      {actionError && (
        <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          Analysis request failed: {actionError}
        </div>
      )}
      {projectCsv && <div role="status" className="mb-4 rounded-lg border border-sky-500/30 bg-sky-500/5 p-4 text-sm text-sky-100">
        Showing canonical CSV data from {data?.source_file || "the project snapshot"}. Current-device analysis controls are unavailable for this source.
      </div>}
      {data?.error && data.analysis_status !== "no_inventory" && (
        <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          Latest analysis attempt failed: {data.error}
          {latest && data.is_fresh && <span> The last successful results for this inventory are still shown.</span>}
        </div>
      )}

      {data?.analysis_status === "unsupported" && (
        <div role="status" className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
          {data.error || "Local Windows driver discovery is unavailable on this backend."}
        </div>
      )}
      {data?.analysis_status === "no_inventory" && (
        <div role="status" className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
          No completed Driver Inventory scan is available. Open Driver Inventory and run a scan before analyzing the blocklist.
          {data.error && <div className="mt-1 text-xs">{data.error}</div>}
        </div>
      )}
      {data?.analysis_status === "not_analyzed" && (
        <div role="status" className="mb-4 rounded-lg border border-blue-500/30 bg-blue-500/10 p-4 text-sm text-blue-100">
          This device has a completed inventory scan, but no successful blocklist analysis is associated with it yet.
        </div>
      )}
      {isStale && (
        <div role="alert" className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
          The displayed results are stale: they belong to inventory scan <span className="font-mono">{data?.results_inventory_scan_id || "unknown"}</span>,
          while the current inventory is <span className="font-mono">{scan?.run_id || "unknown"}</span>. Run Analyse Blocklist to refresh them.
        </div>
      )}
      {data?.analysis_status === "failed" && previousSuccessIsStale && (
        <div role="alert" className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
          The last successful analysis belongs to older inventory scan <span className="font-mono">{latest?.inventory_scan_id}</span>.
          The displayed rows describe the failed attempt for the current scan; retry analysis to produce current results.
        </div>
      )}
      {data?.analysis_status === "failed" && !data.error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          The latest analysis attempt failed. Any earlier successful result is retained and is not replaced by the failed run.
        </div>
      )}

      {loading && !data && <LoadingState />}
      {data && (
        <>
          <Card className="mb-4">
            <CardContent className="grid grid-cols-1 gap-3 pt-5 text-sm sm:grid-cols-2 xl:grid-cols-4">
              <div><div className="text-xs text-muted">Current device</div><div className="mt-1 font-medium">{device?.hostname || "Unavailable"}</div></div>
              <div><div className="text-xs text-muted">Windows version / build</div><div className="mt-1">{device ? `${device.windows_version || "Windows"} · ${device.windows_build || device.windows_version_number || "build unavailable"}` : "Unavailable"}</div></div>
              <div><div className="text-xs text-muted">Latest inventory scan</div><div className="mt-1">{formatDate(scan?.completed_at)}</div></div>
              <div><div className="text-xs text-muted">Last successful blocklist analysis</div><div className="mt-1">{formatDate(latest?.completed_at)}</div></div>
            </CardContent>
          </Card>

          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
            {metrics.map((metric) => (
              <div key={metric.label} className="rounded-lg border border-border bg-card p-4">
                <div className="text-xs text-muted">{isStale ? `Previous · ${metric.label}` : metric.label}</div>
                <div className={`mt-1 text-xl font-semibold ${metric.color}`}>{metric.value.toLocaleString()}</div>
              </div>
            ))}
          </div>

          {data.analysis_status === "success" && !projectCsv && (
            <p className="mb-3 text-xs text-muted">
              Analysis is associated with inventory scan <span className="font-mono">{latest?.inventory_scan_id}</span>.
              A blocklist hash match is not a vulnerability determination.
            </p>
          )}
          {loading && <LoadingState />}

          <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              value={q}
              onChange={(event) => { setQ(event.target.value); setPage(1); }}
              placeholder="Search driver name or SHA256..."
              className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm outline-none focus:border-primary/50"
            />
            <select
              value={status}
              onChange={(event) => { setStatus(event.target.value); setPage(1); }}
              className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm"
            >
              <option value="">All statuses</option>
              <option value="MATCH_FOUND">MATCH_FOUND</option>
              <option value="NO_MATCH_FOUND">NO_MATCH_FOUND</option>
              <option value="MISSING_OR_INVALID_SHA256">MISSING_OR_INVALID_SHA256</option>
              <option value="ANALYSIS_ERROR">ANALYSIS_ERROR</option>
            </select>
            <input
              value={company}
              onChange={(event) => { setCompany(event.target.value); setPage(1); }}
              placeholder="Filter by company..."
              className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm outline-none focus:border-primary/50"
            />
          </div>

          {data.analysis_status === "no_inventory" || data.analysis_status === "not_analyzed" ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted">
              {data.analysis_status === "no_inventory"
                ? "Run Driver Inventory first; no blocklist results are available."
                : "Click Analyse Blocklist to compare this device’s latest inventory with Microsoft’s policy XML."}
            </div>
          ) : (
            <DataTable
              columns={columns}
              data={data.items}
              page={data.page}
              totalPages={data.total_pages}
              total={data.total}
              onPageChange={setPage}
              sortBy={sortBy}
              sortDir={sortDir}
              onSort={onSort}
            />
          )}

          {runs && runs.items.length > 0 && (
            <Card className="mt-6">
              <CardHeader><CardTitle>Recent analysis runs</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {runs.items.slice(0, 5).map((run: BlocklistAnalysisRun) => (
                  <div key={run.run_id} className="flex flex-col gap-2 border-b border-border/70 pb-3 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Badge tone={statusTone(run.status)}>{run.status}</Badge>
                        <span className="text-sm">{formatDate(run.completed_at || run.started_at)}</span>
                      </div>
                      <div className="mt-1 truncate font-mono text-xs text-muted">
                        Inventory scan: {run.inventory_scan_id || "none"} · Analysis run: {run.run_id}
                      </div>
                    </div>
                    <div className="shrink-0 text-xs text-muted">
                      {run.summary?.total_analyzed ?? 0} analyzed · {run.summary?.matches ?? 0} matches
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
