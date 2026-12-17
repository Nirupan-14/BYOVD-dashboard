"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Download, ExternalLink, Gauge, Play, ShieldAlert, UserRound, X } from "lucide-react";
import { api } from "@/lib/api";
import type { RiskAssessmentResponse } from "@/lib/types";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { useDashboardSnapshotRefresh } from "@/components/dashboard/snapshot-watcher";
import { EmptyState, ErrorState, LoadingState } from "@/components/dashboard/states";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge, statusTone } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RefreshControl, type RefreshFeedback } from "@/components/dashboard/refresh-control";
import { shortHash } from "@/lib/utils";

type RiskRow = Record<string, any>;

function splitValues(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  return value == null ? [] : String(value).split(/\s*;\s*|\s*\|\s*/).filter(Boolean);
}

function RiskDetail({
  row,
  onClose,
}: {
  row: RiskRow;
  onClose: () => void;
}) {
  const cves = (row.EvidenceRecords || []) as RiskRow[];
  const blocklistRecords = (row.BlocklistRecords || []) as RiskRow[];
  const missing = (row.MissingMetadataFields || []) as string[];
  const cveIds = splitValues(row.RelatedCVEIDs || row.CVEIDs);
  const cveDetails: RiskRow[] = cves.length
    ? cves
    : cveIds.map((CVE_ID): RiskRow => ({ CVE_ID }));
  return (
    <Card className="mb-5 border-primary/30">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Risk Assessment Detail</CardTitle>
          <p className="mt-1 text-xs text-muted">{row.Name || row.DriverName} · {row.RiskRunID || "Risk run unavailable"}</p>
        </div>
        <button onClick={onClose} className="rounded border border-border p-1.5 text-muted hover:text-text" aria-label="Close risk detail"><X className="h-4 w-4" /></button>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap gap-2">
          <Badge tone={statusTone(row.RiskCategory)}>{row.RiskCategory || "Risk category unavailable"}</Badge>
          <Badge tone={statusTone(row.EvidenceClassification)}>{row.EvidenceClassification || "Evidence classification unavailable"}</Badge>
          <Badge tone={statusTone(row.ConfirmedVulnerable === "YES" ? "MATCH" : row.ConfirmedVulnerable)}>{`ConfirmedVulnerable: ${row.ConfirmedVulnerable || "Unavailable"}`}</Badge>
          <Badge tone={statusTone(row.HumanReviewRequired === "YES" ? "REVIEW" : row.HumanReviewRequired)}>{`HumanReviewRequired: ${row.HumanReviewRequired || "Unavailable"}`}</Badge>
        </div>

        <section>
          <h4 className="text-sm font-semibold">Driver and assessment inputs</h4>
          <dl className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 xl:grid-cols-3">
            {[
              ["Driver", row.Name],
              ["Display name", row.DisplayName],
              ["SHA256", row.SHA256 || "Unavailable"],
              ["Company", row.CompanyName],
              ["Product", row.ProductName],
              ["File version", row.FileVersion],
              ["Signature", row.SignatureStatus],
              ["Risk engine score", row.RiskPriorityScore],
              ["Blocklist", row.BlocklistAssessment],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0 rounded border border-border/70 bg-bg2 p-2">
                <dt className="text-muted">{label}</dt>
                <dd className="mt-1 break-all text-slate-200">{value == null || value === "" ? "Not available" : String(value)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="rounded border border-sky-500/20 bg-sky-500/5 p-3">
          <h4 className="text-sm font-semibold text-sky-200">Existing risk engine reasoning</h4>
          <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-300">{row.RiskAssessmentReason || "Reasoning unavailable."}</p>
          <p className="mt-2 text-xs text-muted">{row.SignatureEvidence || "Signature evidence unavailable."}</p>
          <p className="mt-2 text-xs text-muted">Priority score and category indicate investigation priority only, not vulnerability probability.</p>
        </section>

        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded border border-border/70 p-3">
            <h4 className="text-sm font-semibold">Evidence, provenance, and completeness</h4>
            <dl className="mt-2 space-y-1 text-xs text-muted">
              <div>Evidence classification: <span className="text-slate-200">{row.EvidenceClassification || "Unavailable"}</span></div>
              <div>Evidence status: <span className="text-slate-200">{row.EvidenceStatus || "Unavailable"}</span></div>
              <div>Evidence completeness: <span className="text-slate-200">{row.EvidenceCompleteness || "Unavailable"}</span></div>
              <div>Inventory scan / record: <span className="text-slate-200">{row.InventoryScanID || "Unavailable"} / {row.InventoryRecordID || "Unavailable"}</span></div>
              <div>Blocklist run: <span className="text-slate-200">{row.BlocklistRunID || "Unavailable / stale"}</span></div>
              <div>CVE run: <span className="text-slate-200">{row.CVERunID || "Unavailable / stale"}</span></div>
              <div>Risk run: <span className="text-slate-200">{row.RiskRunID || "Unavailable"}</span></div>
            </dl>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">{row.BlocklistEvidence || "No same-scan blocklist evidence is available."}</p>
            <p className="mt-1 text-xs text-muted">Blocklist rule: {row.MatchedRuleID || "None reported"} · {row.MatchedFriendlyName || "No rule name"}</p>
          </div>
          <div className="rounded border border-border/70 p-3">
            <h4 className="text-sm font-semibold">Missing information and human review</h4>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {missing.length ? `Missing metadata: ${missing.join(", ")}.` : "No recorded missing metadata fields."}
              {row.HumanReviewRequired === "YES" ? " Human review is required independently of the confirmation status." : ""}
            </p>
            <p className="mt-2 text-xs text-amber-100/80">ConfirmedVulnerable is not inferred from HumanReviewRequired, a product/vendor lead, or a blocklist match.</p>
          </div>
        </section>

        <section>
          <h4 className="text-sm font-semibold">Associated CVEs and references ({cveIds.length})</h4>
          {cves.length === 0 && cveIds.length === 0 ? (
            <p className="mt-2 text-xs text-muted">No current same-scan CVE detail is available.</p>
          ) : (
            <div className="mt-2 space-y-3">
              {cveDetails.map((cve, index) => {
                const id = String(cve.CVE_ID || `record-${index + 1}`);
                const url = String(cve.NVD_URL || cve.NVD_API_URL || "");
                const references = splitValues(cve.References || cve.NVD_References);
                return (
                  <article key={`${id}-${index}`} className="rounded border border-border/70 bg-bg2 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {url ? <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">{id}<ExternalLink className="h-3 w-3" /></a> : <strong>{id}</strong>}
                      <Badge tone={statusTone(cve.Severity || cve.NVD_Severity)}>{cve.Severity || cve.NVD_Severity || "Severity unavailable"}</Badge>
                      <Badge tone={statusTone(cve.MatchClassification || cve.DriverLevelAssessment)}>{cve.MatchClassification || cve.DriverLevelAssessment || "Research lead"}</Badge>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-300">{cve.Description || cve.NVDDescription || "Description unavailable."}</p>
                    <p className="mt-2 text-xs text-muted">Validation: {cve.ValidationStatus || "Unavailable"} · Applicability: {cve.ApplicabilityStatus || "Unavailable"}</p>
                    {(cve.ProductMatchEvidence || cve.DriverComponentEvidence || cve.DriverLevelEvidenceNote) && <p className="mt-2 text-xs text-slate-300">Evidence note: {cve.DriverLevelEvidenceNote || cve.DriverComponentEvidence || cve.ProductMatchEvidence}</p>}
                    {references.map((reference: string, referenceIndex: number) => /^https?:\/\//i.test(reference)
                      ? <a key={`${reference}-${referenceIndex}`} className="mt-1 block break-all text-xs text-primary hover:underline" href={reference} target="_blank" rel="noreferrer">{reference}</a>
                      : <span key={`${reference}-${referenceIndex}`} className="mt-1 block text-xs text-muted">{reference}</span>)}
                  </article>
                );
              })}
            </div>
          )}
          {blocklistRecords.length > 0 && <p className="mt-2 text-xs text-muted">Same-scan blocklist records retained: {blocklistRecords.length}.</p>}
        </section>
      </CardContent>
    </Card>
  );
}

export default function RiskPage() {
  const [sourceScope, setSourceScope] = useState<"project_csv" | "current_device">("project_csv");
  const [data, setData] = useState<RiskAssessmentResponse | null>(null);
  const [runs, setRuns] = useState<Record<string, any>[]>([]);
  const [detail, setDetail] = useState<RiskRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFeedback, setRefreshFeedback] = useState<RefreshFeedback | null>(null);
  const refreshLock = useRef(false);
  const [assessing, setAssessing] = useState(false);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [company, setCompany] = useState("");
  const [review, setReview] = useState("");
  const [classification, setClassification] = useState("");
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState("RiskPriorityScore");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const load = useCallback(async (): Promise<RiskAssessmentResponse | null> => {
    setLoading(true);
    setError(null);
    try {
      const assessmentRequest = api.risk({
        source: sourceScope,
        q,
        category,
        company,
        review,
        evidence_classification: sourceScope === "current_device" ? classification : "",
        page,
        page_size: 25,
        sort_by: sortBy,
        sort_dir: sortDir,
      });
      const [assessment, history] = sourceScope === "current_device"
        ? await Promise.all([assessmentRequest, api.riskRuns(10)])
        : [await assessmentRequest, { items: [] as Record<string, any>[] }];
      setData(assessment);
      setRuns(history.items);
      return assessment;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load risk assessment.");
      return null;
    } finally {
      setLoading(false);
    }
  }, [sourceScope, q, category, company, review, classification, page, sortBy, sortDir]);

  const refreshRisk = async () => {
    if (refreshLock.current) return;
    refreshLock.current = true;
    setRefreshing(true);
    setRefreshFeedback(null);
    try {
      await api.refresh();
      const result = await load();
      if (!result) {
        setRefreshFeedback({ type: "error", message: "CSV data refreshed, but risk records could not be reloaded." });
        return;
      }
      setRefreshFeedback({
        type: "success",
        message: `Loaded ${result.source_scope === "project_csv" ? result.source_record_count ?? result.total : result.total} risk records.`,
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not refresh risk data.";
      setError(message);
      setRefreshFeedback({ type: "error", message });
    } finally {
      refreshLock.current = false;
      setRefreshing(false);
    }
  };

  useEffect(() => { void load(); }, [load]);
  useDashboardSnapshotRefresh(() => { void load(); });

  const runAssessment = async () => {
    setAssessing(true);
    setError(null);
    try {
      const result = await api.assessRisk();
      setData(result);
      const history = await api.riskRuns(10);
      setRuns(history.items);
      setPage(1);
      setDetail(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Risk assessment failed.");
    } finally {
      setAssessing(false);
    }
  };

  const openDetail = async (row: RiskRow) => {
    setError(null);
    try {
      const detailResponse = await api.riskDriver(row.SHA256 || row.Name);
      setDetail(detailResponse.items.find((item) => item.InventoryRecordID === row.InventoryRecordID) || detailResponse.items[0] || null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load risk detail.");
    }
  };

  const onSort = (key: string) => {
    if (sortBy === key) setSortDir((direction) => direction === "asc" ? "desc" : "asc");
    else { setSortBy(key); setSortDir(key === "RiskPriorityScore" ? "desc" : "asc"); }
    setPage(1);
  };

  const columns: Column<RiskRow>[] = [
    { key: "Name", header: "Driver", sortable: true, className: "min-w-[140px]", render: (row) => sourceScope === "project_csv"
      ? <span className="font-medium">{row.Name || "Unknown driver"}</span>
      : <button onClick={() => void openDetail(row)} className="text-left font-medium text-primary hover:underline">{row.Name || "Unknown driver"}</button> },
    { key: "SHA256", header: "SHA256", className: "min-w-[150px]", render: (row) => row.SHA256 ? <span title={row.SHA256} className="font-mono text-xs">{shortHash(row.SHA256, 18)}</span> : <Badge tone="yellow">Unavailable</Badge> },
    ...(sourceScope === "project_csv" ? [{
      key: "LinkedDriverEvidenceRecords",
      header: "SHA256-linked evidence",
      className: "min-w-[240px]",
      render: (row: RiskRow) => {
        const records = (row.LinkedDriverEvidenceRecords || []) as RiskRow[];
        return records.length
          ? <span className="block whitespace-normal text-xs">{records.map((record) => `${record.CVE_ID || "CVE unavailable"} · ${record.DriverLevelAssessment || "assessment unavailable"} · ${record.EvidenceSourceFile || "source unavailable"}`).join(" ; ")}</span>
          : <span className="text-xs text-muted">{row.DriverEvidenceMatchBasis === "MISSING_OR_INVALID_SHA256" ? "Hash unavailable; no join" : "No exact SHA256 match"}</span>;
      },
    } satisfies Column<RiskRow>] : []),
    { key: "CompanyName", header: "Company / product", sortable: true, className: "min-w-[170px]", render: (row) => <span className="block whitespace-normal">{row.CompanyName || "Unavailable"}<span className="mt-1 block text-xs text-muted">{row.ProductName || "Product unavailable"}</span></span> },
    { key: "FileVersion", header: "File version", sortable: true, className: "min-w-[120px]" },
    { key: "RiskCategory", header: "Risk category", sortable: true, className: "min-w-[220px]", render: (row) => <Badge className="whitespace-normal" tone={statusTone(row.RiskCategory)}>{row.RiskCategory || "Unavailable"}</Badge> },
    { key: "RiskPriorityScore", header: "Score", sortable: true, className: "min-w-[70px]", render: (row) => row.RiskPriorityScore === undefined || row.RiskPriorityScore === "" ? "Unavailable" : <span className="font-semibold">{row.RiskPriorityScore}</span> },
    { key: "RelatedCVEIDs", header: "Associated CVEs", className: "min-w-[150px]", render: (row) => <span className="block whitespace-normal text-xs">{row.RelatedCVEIDs || row.CVEIDs || "No associated CVEs"}</span> },
    { key: "EvidenceClassification", header: "Evidence classification", className: "min-w-[200px]", render: (row) => <span className="block whitespace-normal text-xs">{row.EvidenceClassification || "Unavailable"}</span> },
    { key: "BlocklistAssessment", header: "Blocklist result", className: "min-w-[190px]", render: (row) => <span className="block whitespace-normal text-xs">{row.BlocklistAssessment || "Unavailable"}</span> },
    { key: "ConfirmedVulnerable", header: "ConfirmedVulnerable", className: "min-w-[150px]", render: (row) => <Badge tone={statusTone(row.ConfirmedVulnerable === "YES" ? "MATCH" : row.ConfirmedVulnerable)}>{row.ConfirmedVulnerable || "Unavailable"}</Badge> },
    { key: "HumanReviewRequired", header: "HumanReviewRequired", className: "min-w-[160px]", render: (row) => <Badge tone={statusTone(row.HumanReviewRequired === "YES" ? "REVIEW" : row.HumanReviewRequired)}>{row.HumanReviewRequired || "Unavailable"}</Badge> },
    { key: "RiskAssessmentReason", header: "Risk explanation", className: "min-w-[260px]", render: (row) => <span className="block whitespace-normal text-xs">{row.RiskAssessmentReason || "Unavailable"}</span> },
    { key: "RecommendedInvestigationPriority", header: "Investigation priority", className: "min-w-[200px]", render: (row) => <span className="block whitespace-normal text-xs">{row.RiskCategory || "Unavailable"}</span> },
  ];

  const summary = data?.summary;
  const hasSummary = !!summary && summary.total_drivers_assessed >= 0;
  const metric = (value: number | undefined) => hasSummary && value !== undefined ? value : "Unavailable";
  const latestRunId = data?.latest_analysis?.run_id;

  return (
    <div>
      <PageHeader
        title="Risk Assessment"
        description={sourceScope === "project_csv"
          ? "Displays the canonical driver_risk_assessment.csv records and their source categories. Risk categories prioritize investigation and do not confirm vulnerability."
          : "Investigation prioritisation from the existing risk engine, using current-device results linked only to the same inventory scan. Scores are not vulnerability probabilities."}
        actions={
          <div className="flex flex-wrap gap-2">
            <RefreshControl label="Refresh Risk Assessment Data" busy={refreshing} onRefresh={() => void refreshRisk()} feedback={refreshFeedback} />
            {sourceScope === "current_device" && (
              <>
                <button onClick={() => void runAssessment()} disabled={assessing} className="inline-flex items-center gap-2 rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-primary hover:bg-primary/15 disabled:cursor-not-allowed disabled:opacity-50">
                  <Play className="h-4 w-4" />{assessing ? "Assessing…" : "Assess current inventory"}
                </button>
                <a aria-disabled={!data?.is_fresh} href={data?.is_fresh ? api.riskExportUrl() : undefined} className={`inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm hover:bg-white/5 ${data?.is_fresh ? "" : "pointer-events-none opacity-50"}`}>
                  <Download className="h-4 w-4" />Export current run
                </a>
              </>
            )}
          </div>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-muted">
        <label className="flex items-center gap-2">
          Data source
          <select
            value={sourceScope}
            onChange={(event) => {
              setSourceScope(event.target.value as "project_csv" | "current_device");
              setClassification("");
              setPage(1);
              setDetail(null);
              setData(null);
              setRuns([]);
            }}
            className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm text-text"
          >
            <option value="project_csv">Project CSV assessment</option>
            <option value="current_device">Current-device scan</option>
          </select>
        </label>
        {data?.source_file && <span>Source: {data.source_file} · {data.source_record_count ?? data.total} records</span>}
        {data?.last_refreshed && <span>Last refreshed: {new Date(data.last_refreshed).toLocaleString()}</span>}
      </div>

      {error && <ErrorState message={error} onRetry={() => void load()} />}
      {sourceScope === "current_device" && data && data.latest_analysis && !data.is_fresh && (
        <div className="mb-3 flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          This risk run is stale: its inventory or upstream analysis run IDs differ from the latest successful data. Reassess to create a current run without overwriting history.
        </div>
      )}
      {data?.analysis_status === "failed" && data.latest_attempt?.error && (
        <div className="mb-3 rounded-md border border-red-500/30 bg-red-500/5 px-4 py-3 text-xs text-red-200">
          The latest assessment attempt failed: {String(data.latest_attempt.error)}. The last successful run is preserved.
        </div>
      )}
      {data?.warnings.map((warning, index) => (
        <div key={`${warning}-${index}`} className="mb-3 flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{warning}
        </div>
      ))}

      {data?.source_scope === "project_csv" && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted">
          <Badge tone={data.is_fresh ? "green" : "yellow"}>{data.analysis_status === "empty" ? "CSV available · 0 records" : "Project CSV assessment"}</Badge>
        </div>
      )}
      {data?.inventory_scan && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted">
          <Badge tone={data.is_fresh ? "green" : "yellow"}>{`Risk status: ${data.analysis_status}`}</Badge>
          <Badge tone="blue">{`Inventory scan: ${data.inventory_scan.run_id}`}</Badge>
          {latestRunId && <Badge tone="blue">{`Risk run: ${latestRunId}`}</Badge>}
          {data.latest_analysis?.blocklist_run_id && <Badge tone="blue">{`Blocklist run: ${data.latest_analysis.blocklist_run_id}`}</Badge>}
          {data.latest_analysis?.cve_run_id && <Badge tone="blue">{`CVE run: ${data.latest_analysis.cve_run_id}`}</Badge>}
        </div>
      )}

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Drivers assessed" value={metric(summary?.total_drivers_assessed)} icon={Gauge} tone="blue" />
        <StatCard title="Drivers requiring investigation" value={metric(summary?.drivers_requiring_investigation)} icon={AlertTriangle} tone="yellow" />
        <StatCard title="Confirmed vulnerable" value={metric(summary?.confirmed_vulnerable_drivers)} icon={ShieldAlert} tone="red" subtitle="Independent from review status" />
        <StatCard title="Human review required" value={metric(summary?.drivers_requiring_human_review)} icon={UserRound} tone="yellow" />
        <StatCard title="Critical priority" value={metric(summary?.critical_priority)} icon={AlertTriangle} tone="red" />
        <StatCard title="High priority" value={metric(summary?.high_priority)} icon={AlertTriangle} tone="red" />
        <StatCard title="Medium priority" value={metric(summary?.medium_priority)} icon={Gauge} tone="yellow" />
        <StatCard title="Low / informational" value={hasSummary ? `${summary?.low_priority ?? 0} / ${summary?.no_direct_risk_signal ?? 0}` : "Unavailable"} icon={Gauge} tone="blue" />
        <StatCard title="Incomplete evidence" value={metric(summary?.incomplete_evidence)} icon={AlertTriangle} tone="yellow" />
        <StatCard title="No direct risk signal" value={metric(summary?.no_direct_risk_signal)} icon={ShieldAlert} tone="gray" />
      </div>

      {detail && <RiskDetail row={detail} onClose={() => setDetail(null)} />}

      <div className={`mb-4 grid grid-cols-1 gap-4 ${sourceScope === "current_device" ? "xl:grid-cols-3" : "xl:grid-cols-1"}`}>
        {sourceScope === "current_device" && (
          <Card className="xl:col-span-2">
            <CardHeader><CardTitle>Current run history</CardTitle></CardHeader>
            <CardContent>
              {runs.length === 0 ? <p className="text-xs text-muted">No risk assessment runs are stored for this device yet.</p> : (
                <div className="space-y-2">
                  {runs.slice(0, 5).map((run) => (
                    <div key={run.run_id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-border/70 bg-bg2 px-3 py-2 text-xs">
                      <span className="font-mono text-slate-200">{run.run_id}</span>
                      <span className="text-muted">Inventory: {run.inventory_scan_id || "Unavailable"}</span>
                      <Badge tone={statusTone(run.status)}>{run.status}</Badge>
                      <span className="text-muted">{run.completed_at || run.started_at || "Time unavailable"}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader><CardTitle>Interpretation</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs text-muted">
            <p>{data?.interpretation_note || "Run an assessment to see current device results."}</p>
            <p><span className="text-slate-200">HumanReviewRequired</span> can be YES while <span className="text-slate-200">ConfirmedVulnerable</span> remains NO.</p>
            <p>Product/vendor matches and blocklist matches are investigation leads or policy evidence, not proof of vulnerability.</p>
          </CardContent>
        </Card>
      </div>

      <Card className="mb-4">
        <CardHeader><CardTitle>Search and filter {sourceScope === "project_csv" ? "project risk records" : "risk results"}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          <input value={q} onChange={(event) => { setQ(event.target.value); setPage(1); }} placeholder="Driver, SHA256, company, CVE..." className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm outline-none focus:border-primary/50" />
          <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm">
            <option value="">All risk categories</option>
            {["CRITICAL_INVESTIGATION_PRIORITY", "HIGH_INVESTIGATION_PRIORITY", "MEDIUM_INVESTIGATION_PRIORITY", "INCOMPLETE_EVIDENCE", "LOWER_PRIORITY_MANUAL_REVIEW", "NO_DIRECT_RISK_SIGNAL_FOUND"].map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <input value={company} onChange={(event) => { setCompany(event.target.value); setPage(1); }} placeholder="Filter by company..." className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm outline-none focus:border-primary/50" />
          <select value={review} onChange={(event) => { setReview(event.target.value); setPage(1); }} className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm"><option value="">All human review states</option><option value="YES">Review required</option><option value="NO">No review required</option></select>
          {sourceScope === "current_device" && (
            <select value={classification} onChange={(event) => { setClassification(event.target.value); setPage(1); }} className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm">
              <option value="">All evidence classifications</option>
              {["DRIVER_LEVEL_EVIDENCE", "PRODUCT_LEVEL_MATCH", "VENDOR_LEVEL_MATCH", "DIFFERENT_COMPONENT_MATCH", "INSUFFICIENT_EVIDENCE", "NO_RELEVANT_MATCH"].map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          )}
        </CardContent>
      </Card>

      {loading && <LoadingState />}
      {!loading && !error && data?.analysis_status === "empty" && <EmptyState message="driver_risk_assessment.csv is available but contains zero assessment records." />}
      {!loading && !error && sourceScope === "current_device" && data && !data.latest_analysis && <EmptyState message="No risk assessment run exists yet. Select “Assess current inventory” to use the existing risk engine on the current device data." />}
      {!loading && !error && data && data.analysis_status !== "empty" && data.total === 0 && <EmptyState message="No risk rows match the current search and filters." />}
      {data && (sourceScope === "project_csv" ? data.analysis_status === "success" : Boolean(data.latest_analysis)) && (
        <DataTable columns={columns} data={data.items as RiskRow[]} page={data.page} totalPages={data.total_pages} total={data.total} onPageChange={setPage} sortBy={sortBy} sortDir={sortDir} onSort={onSort} />
      )}
      <p className="mt-3 text-xs text-muted">Risk is investigation priority, not a vulnerability verdict. The existing engine keeps ConfirmedVulnerable and HumanReviewRequired as independent fields.</p>
    </div>
  );
}
