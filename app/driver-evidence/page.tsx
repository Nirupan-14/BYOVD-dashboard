"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Download, ExternalLink, FileSearch, ShieldCheck, X } from "lucide-react";
import { api } from "@/lib/api";
import type { DriverEvidenceDetailResponse, DriverEvidenceRecord, DriverEvidenceResponse } from "@/lib/types";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { useDashboardSnapshotRefresh } from "@/components/dashboard/snapshot-watcher";
import { EmptyState, ErrorState, LoadingState } from "@/components/dashboard/states";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge, statusTone } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RefreshControl, type RefreshFeedback } from "@/components/dashboard/refresh-control";
import { shortHash } from "@/lib/utils";

function joined(value: unknown): string {
  if (Array.isArray(value)) return value.filter(Boolean).join(" ; ");
  return value == null ? "" : String(value);
}

function referenceList(value: unknown): string[] {
  return joined(value).split(/\s*;\s*|\s*\|\s*/).filter(Boolean);
}

function EvidenceDetail({
  detail,
  selectedRecordId,
  onClose,
}: {
  detail: DriverEvidenceDetailResponse;
  selectedRecordId: string;
  onClose: () => void;
}) {
  const row = detail.items.find((item) => item.inventory_record_id === selectedRecordId) || detail.items[0];
  if (!row) {
    return <EmptyState message="No current-inventory driver record matched this identity." />;
  }
  const cves = (row.RelatedCVERecords || []) as Record<string, any>[];
  const analysisRecords = (row.RelatedAnalysisRecords || []) as Record<string, any>[];
  const direct = (row.DriverLevelEvidenceRecords || []) as Record<string, any>[];
  const candidates = (row.CandidateReviewRecords || []) as Record<string, any>[];
  const evidence = (row.CveEvidenceVerificationRecords || []) as Record<string, any>[];
  const missing = (row.MissingMetadataFields || []) as string[];
  const classifications = (row.EvidenceClassifications || []) as string[];

  return (
    <Card className="mb-5 border-primary/30">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Driver Evidence Detail</CardTitle>
          <p className="mt-1 text-xs text-muted">
            {row.Name} · inventory row {row.inventory_record_index} · SHA256 {row.SHA256 ? shortHash(row.SHA256, 20) : "unavailable"}
          </p>
        </div>
        <button onClick={onClose} className="rounded border border-border p-1.5 text-muted hover:text-text" aria-label="Close driver evidence detail">
          <X className="h-4 w-4" />
        </button>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap gap-2">
          <Badge tone={statusTone(row.EvidenceClassification)}>{row.EvidenceClassification}</Badge>
          {classifications.filter((classification) => classification !== row.EvidenceClassification).map((classification) => <Badge key={classification} tone={statusTone(classification)}>{classification}</Badge>)}
          <Badge tone={statusTone(row.EvidenceStatus)}>{row.EvidenceStatus}</Badge>
          <Badge tone={statusTone(row.BlocklistMatch === "YES" ? "MATCH" : row.BlocklistMatch)}>{`Blocklist: ${row.BlocklistMatch || "Unknown"}`}</Badge>
          <Badge tone={statusTone(row.HumanReviewRequired === "YES" ? "REVIEW" : row.HumanReviewRequired)}>{`Human review: ${row.HumanReviewRequired || "Unknown"}`}</Badge>
        </div>

        <section>
          <h4 className="text-sm font-semibold">Driver identity and metadata</h4>
          <dl className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 xl:grid-cols-3">
            {[
              ["Driver name", row.Name],
              ["Display name", row.DisplayName],
              ["Filename", row.OriginalFilename],
              ["Resolved path", row.ResolvedPath || row.PathName],
              ["Exact SHA256 used for correlation", row.SHA256 || "Missing or invalid; driver-name fallback used when available"],
              ["Company", row.CompanyName],
              ["Product", row.ProductName],
              ["File version", row.FileVersion],
              ["Product version", row.ProductVersion],
              ["Signature status", row.SignatureStatus],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0 rounded border border-border/70 bg-bg2 p-2">
                <dt className="text-muted">{label}</dt>
                <dd className="mt-1 break-all text-slate-200">{value || "Not available"}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="rounded border border-sky-500/20 bg-sky-500/5 p-3 text-xs">
          <h4 className="font-semibold text-sky-200">Evidence interpretation</h4>
          <p className="mt-1 leading-relaxed text-slate-300">{row.EvidenceExplanation || "The available evidence does not establish driver vulnerability."}</p>
          <p className="mt-2 text-muted">Applicability: {row.ApplicabilityStatus || "Unavailable"} · Validation: {row.ValidationStatus || "Unavailable"}</p>
        </section>

        <section>
          <h4 className="text-sm font-semibold">Related CVE records ({cves.length})</h4>
          {cves.length === 0 ? (
            <p className="mt-2 text-xs text-muted">No same-scan CVE records are available for this driver.</p>
          ) : (
            <div className="mt-2 space-y-3">
              {cves.map((cve, index) => {
                const id = String(cve.CVE_ID || `record-${index + 1}`);
                const url = String(cve.NVD_URL || cve.NVD_API_URL || "");
                const refs = referenceList(cve.References || cve.NVD_References);
                return (
                  <article key={`${id}-${index}`} className="rounded border border-border/70 bg-bg2 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {url ? <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">{id}<ExternalLink className="h-3 w-3" /></a> : <strong>{id}</strong>}
                      <Badge tone={statusTone(cve.Severity || cve.NVD_Severity)}>{cve.Severity || cve.NVD_Severity || "Severity unavailable"}</Badge>
                      <Badge tone={statusTone(cve.MatchClassification || cve.DriverLevelAssessment)}>{cve.MatchClassification || cve.DriverLevelAssessment || "Classification unavailable"}</Badge>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-300">{cve.Description || cve.NVDDescription || "Description unavailable."}</p>
                    <p className="mt-2 text-xs text-muted">Validation: {cve.ValidationStatus || "Unavailable"} · Applicability: {cve.ApplicabilityStatus || "Unavailable"}</p>
                    {(cve.ProductMatchEvidence || cve.ProductVersionEvidence || cve.DriverComponentEvidence || cve.DriverLevelEvidenceNote) && (
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">
                        Matching explanation: {cve.DriverLevelEvidenceNote || cve.DriverComponentEvidence || cve.ProductVersionEvidence || cve.ProductMatchEvidence}
                      </p>
                    )}
                    {refs.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                        {refs.map((ref, refIndex) => /^https?:\/\//i.test(ref)
                          ? <a key={`${ref}-${refIndex}`} className="text-primary hover:underline break-all" href={ref} target="_blank" rel="noreferrer">{ref}</a>
                          : <span key={`${ref}-${refIndex}`} className="text-muted">{ref}</span>)}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {analysisRecords.length > 0 && (
          <section>
            <h4 className="text-sm font-semibold">Matched NVD/CVE analysis rows without a verified CVE ID ({analysisRecords.length})</h4>
            <div className="mt-2 space-y-2">
              {analysisRecords.map((record, index) => {
                const note = record.DriverLevelEvidenceNote
                  || record.ProductMatchEvidence
                  || record.DriverComponentEvidence
                  || record.EvidenceNote;
                return (
                  <article key={`analysis-row-${index}`} className="rounded border border-border/70 bg-bg2 p-3 text-xs">
                    <p className="font-medium">{record.CVE_ID || "No CVE identifier recorded"}</p>
                    <p className="mt-1 text-muted">
                      Classification: {record.MatchClassification || record.DriverLevelAssessment || "Unavailable"}
                      {" · "}Validation: {record.ValidationStatus || "Unavailable"}
                      {" · "}Applicability: {record.ApplicabilityStatus || "Unavailable"}
                    </p>
                    {note && <p className="mt-2 leading-relaxed text-slate-300">{note}</p>}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded border border-border/70 p-3">
            <h4 className="text-sm font-semibold">Evidence provenance</h4>
            <dl className="mt-2 space-y-1 text-xs text-muted">
              <div>Inventory scan: <span className="text-slate-200">{row.inventory_scan_id || "Unavailable"}</span></div>
              <div>Inventory row: <span className="text-slate-200">{row.inventory_record_id || "Unavailable"}</span></div>
              <div>Blocklist run: <span className="text-slate-200">{row.blocklist_run_id || "Unavailable / stale"}</span></div>
              <div>CVE run: <span className="text-slate-200">{row.cve_run_id || "Unavailable / stale"}</span></div>
              <div>Per-row NVD search outcome: <span className="text-slate-200">{row.cve_search_outcome || "Unavailable"}</span></div>
              <div>Per-row search source: <span className="text-slate-200">{row.cve_search_source || "Unavailable"}</span></div>
            </dl>
          </div>
          <div className="rounded border border-border/70 p-3">
            <h4 className="text-sm font-semibold">Blocklist and verification</h4>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">{row.BlocklistEvidence || "No same-scan blocklist evidence is available."}</p>
            <p className="mt-2 text-xs text-muted">Rule IDs: {row.MatchedRuleID || "None reported"} · Rule names: {row.MatchedFriendlyName || "None reported"}</p>
            <p className="mt-2 text-xs text-muted">Driver-level verification records: {direct.length} · Candidate review records: {candidates.length} · CVE evidence verification records: {evidence.length}</p>
          </div>
        </section>

        <section className="rounded border border-amber-500/20 bg-amber-500/5 p-3">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-amber-200"><AlertTriangle className="h-4 w-4" />Missing information and human review</h4>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            {missing.length ? `Missing metadata: ${missing.join(", ")}.` : "No required metadata fields were identified as missing."}
            {row.HumanReviewRequired === "YES" ? ` Human review is required because the evidence classification is ${row.EvidenceClassification}${row.BlocklistMatch === "YES" ? " and a blocklist hash match requires policy review" : ""}.` : " The current evidence does not flag mandatory human review."}
          </p>
          <p className="mt-2 text-xs text-amber-100/80">A product/vendor match, different-component match, NVD search hit, or blocklist hash match is not by itself proof that this driver is vulnerable. Confirmed vulnerability remains separate from review status.</p>
        </section>
      </CardContent>
    </Card>
  );
}

export default function EvidencePage() {
  const [sourceScope, setSourceScope] = useState<"project_csv" | "current_device">("project_csv");
  const [data, setData] = useState<DriverEvidenceResponse | null>(null);
  const [detail, setDetail] = useState<DriverEvidenceDetailResponse | null>(null);
  const [detailRecordId, setDetailRecordId] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFeedback, setRefreshFeedback] = useState<RefreshFeedback | null>(null);
  const refreshLock = useRef(false);
  const [q, setQ] = useState("");
  const [classification, setClassification] = useState("");
  const [validation, setValidation] = useState("");
  const [blocklist, setBlocklist] = useState("");
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState("Name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const load = useCallback(async (): Promise<DriverEvidenceResponse | null> => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.evidence({
        source: sourceScope, q, classification, validation, blocklist, page, page_size: 25, sort_by: sortBy, sort_dir: sortDir,
      });
      setData(result);
      return result;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load driver evidence.");
      return null;
    } finally {
      setLoading(false);
    }
  }, [sourceScope, q, classification, validation, blocklist, page, sortBy, sortDir]);

  const refreshEvidence = async () => {
    if (refreshLock.current) return;
    refreshLock.current = true;
    setRefreshing(true);
    setRefreshFeedback(null);
    try {
      await api.refresh();
      const result = await load();
      if (!result) {
        setRefreshFeedback({ type: "error", message: "CSV data refreshed, but evidence records could not be reloaded." });
        return;
      }
      setRefreshFeedback({
        type: "success",
        message: `Loaded ${result.source_scope === "project_csv" ? result.source_record_count ?? result.total : result.total} evidence records.`,
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not refresh evidence data.";
      setError(message);
      setRefreshFeedback({ type: "error", message });
    } finally {
      refreshLock.current = false;
      setRefreshing(false);
    }
  };

  useEffect(() => { void load(); }, [load]);
  useDashboardSnapshotRefresh(() => { void load(); });

  const openDetail = async (row: DriverEvidenceRecord) => {
    setDetail(null);
    setDetailRecordId(row.inventory_record_id || "");
    setDetailLoading(true);
    try {
      const identity = row.SHA256 || row.Name;
      setDetail(await api.evidenceDriver(identity));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load driver evidence detail.");
    } finally {
      setDetailLoading(false);
    }
  };

  const onSort = (key: string) => {
    if (sortBy === key) setSortDir((direction) => direction === "asc" ? "desc" : "asc");
    else { setSortBy(key); setSortDir("asc"); }
    setPage(1);
  };

  const columns: Column<DriverEvidenceRecord>[] = [
    { key: "Name", header: "Driver", sortable: true, className: "min-w-[140px]", render: (row) => sourceScope === "project_csv"
      ? <span className="font-medium">{row.Name || "Unknown driver"}</span>
      : <button onClick={() => void openDetail(row)} className="text-left font-medium text-primary hover:underline">{row.Name || "Unknown driver"}</button> },
    { key: "DisplayName", header: "Display name", sortable: true, className: "min-w-[170px]" },
    { key: "OriginalFilename", header: "Filename / path", className: "min-w-[220px]", render: (row) => <span className="block whitespace-normal break-all text-xs">{row.OriginalFilename || "Filename unavailable"}<span className="mt-1 block text-muted">{row.ResolvedPath || row.PathName || "Path unavailable"}</span></span> },
    { key: "SHA256", header: "SHA256", className: "min-w-[150px]", render: (row) => row.SHA256 ? <span title={row.SHA256} className="font-mono text-xs">{shortHash(row.SHA256, 18)}</span> : <Badge tone="yellow">Unavailable</Badge> },
    { key: "CompanyName", header: "Company / product", sortable: true, className: "min-w-[170px]", render: (row) => <span className="block whitespace-normal">{row.CompanyName || "Company unavailable"}<span className="mt-1 block text-xs text-muted">{row.ProductName || "Product unavailable"}</span></span> },
    { key: "FileVersion", header: "Version", sortable: true, className: "min-w-[120px]" },
    { key: "SignatureStatus", header: "Signature", sortable: true, className: "min-w-[110px]" },
    { key: "CVEIDs", header: "CVE IDs / severity", className: "min-w-[170px]", render: (row) => <span className="block whitespace-normal text-xs">{row.CVEIDs || "No CVE IDs"}<span className="mt-1 block text-muted">{row.CVESeverity || "Severity unavailable"}</span></span> },
    { key: "EvidenceClassification", header: "Classification", sortable: true, className: "min-w-[210px]", render: (row) => <span className="flex min-w-[180px] flex-wrap gap-1"><Badge className="whitespace-normal" tone={statusTone(row.EvidenceClassification)}>{row.EvidenceClassification}</Badge>{((row.EvidenceClassifications || []) as string[]).filter((item) => item !== row.EvidenceClassification).map((item) => <Badge key={item} className="whitespace-normal" tone={statusTone(item)}>{item}</Badge>)}</span> },
    { key: "ValidationStatus", header: "Validation", className: "min-w-[180px]", render: (row) => <span className="block whitespace-normal text-xs">{row.ValidationStatus || "Unavailable"}</span> },
    { key: "EvidenceStatus", header: "Evidence status", sortable: true, className: "min-w-[190px]", render: (row) => <span className="block whitespace-normal text-xs">{row.EvidenceStatus || "Unavailable"}</span> },
    { key: "BlocklistMatch", header: "Blocklist", className: "min-w-[110px]", render: (row) => <Badge tone={statusTone(row.BlocklistMatch === "YES" ? "MATCH" : row.BlocklistMatch)}>{row.BlocklistMatch || "Unknown"}</Badge> },
    { key: "HumanReviewRequired", header: "Human review", className: "min-w-[110px]", render: (row) => <Badge tone={statusTone(row.HumanReviewRequired === "YES" ? "REVIEW" : row.HumanReviewRequired)}>{row.HumanReviewRequired || "Unknown"}</Badge> },
  ];

  const summary = data?.summary;
  const hasData = data?.analysis_status === "success" || data?.analysis_status === "empty";
  const count = (value: number | undefined) => hasData && value !== undefined ? value : "Unavailable";

  return (
    <div>
      <PageHeader
        title="Driver Evidence"
        description={sourceScope === "project_csv"
          ? "Reads the canonical driver-level evidence CSV and preserves its driver, SHA256, CVE and assessment fields. Evidence rows are not vulnerability confirmations."
          : "Correlates current-device inventory with same-scan blocklist and NVD/CVE evidence, preserving per-row provenance."}
        actions={
          <div className="flex flex-wrap items-start gap-2">
            <RefreshControl label="Refresh Evidence Data" busy={refreshing} onRefresh={() => void refreshEvidence()} feedback={refreshFeedback} />
            {sourceScope === "current_device" && <a href={api.evidenceExportUrl()} className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm hover:bg-white/5"><Download className="h-4 w-4" />Export current inventory</a>}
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
              setBlocklist("");
              setPage(1);
              setDetail(null);
              setData(null);
            }}
            className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm text-text"
          >
            <option value="project_csv">Project CSV evidence</option>
            <option value="current_device">Current-device scan</option>
          </select>
        </label>
        {data?.source_file && <span>Source: {data.source_file} · {data.source_record_count ?? data.total} records</span>}
        {data?.last_refreshed && <span>Last refreshed: {new Date(data.last_refreshed).toLocaleString()}</span>}
      </div>

      {data?.warnings.map((warning, index) => (
        <div key={`${warning}-${index}`} className="mb-3 flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{warning}
        </div>
      ))}
      {data?.analysis_status === "no_inventory" && <EmptyState message="No successful device inventory is available. Scan the current Windows device before reviewing evidence." />}
      {data && data.source_scope === "project_csv" && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted">
          <Badge tone={data.is_fresh ? "green" : "yellow"}>{data.analysis_status === "empty" ? "CSV available · 0 records" : "Project CSV evidence"}</Badge>
          <Badge tone={data.blocklist_analysis?.available ? "blue" : "yellow"}>{`Blocklist source: ${data.blocklist_analysis?.available ? "available" : "unavailable"}`}</Badge>
        </div>
      )}
      {data && data.inventory_scan && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted">
          <Badge tone="blue">Inventory scan {data.inventory_scan.run_id}</Badge>
          <Badge tone={data.blocklist_analysis?.is_fresh ? "green" : "yellow"}>Blocklist {data.blocklist_analysis?.is_fresh ? "current" : "unavailable / stale"}</Badge>
          <Badge tone={data.cve_analysis?.is_fresh ? "green" : "yellow"}>CVE analysis {data.cve_analysis?.is_fresh ? "current" : "unavailable / stale"}</Badge>
        </div>
      )}

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          title={sourceScope === "project_csv" ? "Assessment records" : "Drivers with evidence"}
          value={sourceScope === "project_csv" ? count(data?.source_record_count ?? data?.total) : count(summary?.drivers_with_evidence)}
          icon={FileSearch}
          tone="blue"
        />
        <StatCard title={sourceScope === "project_csv" ? "Direct driver-level evidence" : "Driver-level evidence"} value={count(summary?.driver_level_evidence)} icon={ShieldCheck} tone="red" subtitle="Same-component verification signal; distinct from product-level matches" />
        <StatCard title="Product / vendor matches" value={hasData ? `${summary?.product_level_matches ?? 0} / ${summary?.vendor_level_matches ?? 0}` : "Unavailable"} icon={FileSearch} tone="yellow" />
        <StatCard title="Different component" value={count(summary?.different_component_matches)} icon={AlertTriangle} tone="yellow" />
        <StatCard title="Insufficient / no match" value={hasData ? `${summary?.insufficient_evidence ?? 0} / ${summary?.no_relevant_matches ?? 0}` : "Unavailable"} icon={FileSearch} tone="gray" />
        <StatCard title="Missing metadata" value={count(summary?.missing_metadata)} icon={AlertTriangle} tone="yellow" />
        <StatCard title="Missing / invalid SHA256" value={count(summary?.missing_or_invalid_sha256)} icon={AlertTriangle} tone="yellow" />
        <StatCard title="Blocklist hash matches" value={count(summary?.blocklist_hash_matches)} icon={ShieldCheck} tone="red" subtitle="Policy evidence only" />
        <StatCard title="Inventory rows" value={count(summary?.total_drivers)} icon={FileSearch} tone="blue" />
      </div>

      {detailLoading && <LoadingState label="Loading driver evidence detail..." />}
      {detail && <EvidenceDetail detail={detail} selectedRecordId={detailRecordId} onClose={() => setDetail(null)} />}

      <Card className="mb-4">
        <CardHeader><CardTitle>{sourceScope === "project_csv" ? "Search and filter project evidence records" : "Search and filter current inventory evidence"}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <input value={q} onChange={(event) => { setQ(event.target.value); setPage(1); }} placeholder="Driver, path, SHA256, CVE, company..." className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm outline-none focus:border-primary/50" />
          <select value={classification} onChange={(event) => { setClassification(event.target.value); setPage(1); }} className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm">
            <option value="">All evidence classifications</option>
            {(sourceScope === "project_csv"
              ? data?.assessment_options || []
              : ["DRIVER_LEVEL_EVIDENCE", "PRODUCT_LEVEL_MATCH", "VENDOR_LEVEL_MATCH", "DIFFERENT_COMPONENT_MATCH", "INSUFFICIENT_EVIDENCE", "NO_RELEVANT_MATCH", "MISSING_METADATA", "MISSING_OR_INVALID_SHA256", "BLOCKLIST_HASH_MATCH", "BLOCKLIST_NO_MATCH"]
            ).map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <input value={validation} onChange={(event) => { setValidation(event.target.value); setPage(1); }} placeholder="Filter validation status..." className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm outline-none focus:border-primary/50" />
          {sourceScope === "current_device" && (
            <select value={blocklist} onChange={(event) => { setBlocklist(event.target.value); setPage(1); }} className="rounded-md border border-border bg-bg2 px-3 py-2 text-sm">
              <option value="">All blocklist states</option><option value="YES">Hash match</option><option value="NO">No hash match</option><option value="UNKNOWN">Unknown / unavailable</option>
            </select>
          )}
        </CardContent>
      </Card>

      {loading && <LoadingState />}
      {error && <ErrorState message={error} onRetry={() => void load()} />}
      {!loading && !error && data?.analysis_status === "empty" && <EmptyState message="driver_level_results.csv is available but contains zero evidence records." />}
      {!loading && !error && data && data.analysis_status !== "no_inventory" && data.analysis_status !== "empty" && data.total === 0 && <EmptyState message="No evidence records match the current search and filters." />}
      {data && data.analysis_status !== "no_inventory" && data.analysis_status !== "empty" && (
        <DataTable columns={columns} data={data.items} page={data.page} totalPages={data.total_pages} total={data.total} onPageChange={setPage} sortBy={sortBy} sortDir={sortDir} onSort={onSort} />
      )}
      <p className="mt-3 text-xs text-muted">Direct driver-level evidence, product/vendor leads, blocklist policy matches, and missing evidence remain distinct. A non-match is not a safety finding.</p>
    </div>
  );
}
