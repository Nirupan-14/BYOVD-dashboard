"use client";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import type { DriverDetailResponse } from "@/lib/types";
import { PageHeader } from "@/components/dashboard/page-header";
import { useDashboardSnapshotRefresh } from "@/components/dashboard/snapshot-watcher";
import { LoadingState, ErrorState } from "@/components/dashboard/states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, statusTone } from "@/components/ui/badge";
import { ArrowLeft, Download } from "lucide-react";

function Row({ label, value }: { label: string; value?: any }) {
  const v = value === undefined || value === null || String(value).trim() === "" ? "—" : String(value);
  return (
    <div className="py-2 border-b border-border/50 last:border-0">
      <div className="text-[11px] uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-sm text-slate-200 break-words whitespace-pre-wrap">{v}</div>
    </div>
  );
}

export default function DriverDetailPage() {
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id || "");
  const [data, setData] = useState<DriverDetailResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true); setErr(null);
    try { setData(await api.driver(id)); }
    catch (e: any) { setErr(e.message); }
    finally { setLoading(false); }
  }, [id]);

  useEffect(() => { load(); }, [load]);
  useDashboardSnapshotRefresh(load);

  const d = data?.driver || {};
  return (
    <div>
      <div className="mb-4"><Link href="/drivers" className="inline-flex items-center gap-2 text-sm text-muted hover:text-text"><ArrowLeft className="h-4 w-4" />Back to Driver Inventory</Link></div>
      <PageHeader title={`Driver: ${String(d.Name || id)}`} description="Complete driver profile from available analysis sources. Identity is matched by SHA256 when possible; name fallback is indicated."
        actions={<a href={api.driverReportUrl(id)} className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-border bg-card hover:bg-white/5 text-sm"><Download className="h-4 w-4" />Export Driver Report</a>} />
      {loading && <LoadingState />}
      {err && <ErrorState message={err} onRetry={load} />}
      {data && (
        <div className="space-y-4">
          {(((data as any)?.warnings?.length || 0) > 0) && (
            <div className="space-y-2">{(((data as any)?.warnings || []) as any[]).map((w: any, i: number) => <div key={i} className="rounded-md border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs text-amber-100">[{w.code}] {w.message}</div>)}</div>
          )}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <Card className="xl:col-span-2">
              <CardHeader><CardTitle>Driver Identity & Metadata</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
                <Row label="Driver Name" value={d.Name} />
                <Row label="Display Name" value={d.DisplayName} />
                <Row label="Company" value={d.CompanyName} />
                <Row label="Product" value={d.ProductName} />
                <Row label="Original Filename" value={d.OriginalFilename} />
                <Row label="File Version" value={d.FileVersion} />
                <Row label="Product Version" value={d.ProductVersion} />
                <Row label="SHA256 (preferred identity)" value={d.SHA256 || d.DriverSHA256} />
                <Row label="Resolved Path (source host)" value={d.ResolvedPath || d.PathName} />
                <Row label="Path Exists (source host)" value={d.PathExists} />
                <Row label="State / Started" value={`${d.State || "—"} / ${d.Started || "—"}`} />
                <Row label="Service Type / Start Mode" value={`${d.ServiceType || "—"} / ${d.StartMode || "—"}`} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Signature & Match</CardTitle></CardHeader>
              <CardContent>
                <Row label="Signature Status" value={d.SignatureStatus} />
                <Row label="Signer Subject" value={d.SignerSubject} />
                <Row label="Thumbprint" value={d.Thumbprint} />
                <Row label="Match Basis" value={(data as any).match_basis} />
                <div className="mt-3 text-xs text-muted">A valid signature does not prove a driver is safe. Match basis indicates how this record was linked.</div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Card>
              <CardHeader><CardTitle>Microsoft Blocklist Result</CardTitle></CardHeader>
              <CardContent>
                {data.blocklist ? (
                  <div className="space-y-1">
                    <div className="mb-2"><Badge tone={statusTone(String(data.blocklist.AnalysisStatus || ""))}>{String(data.blocklist.AnalysisStatus || "—")}</Badge></div>
                    <Row label="Analysis Status" value={data.blocklist.AnalysisStatus} />
                    <Row label="Matched Rule ID" value={data.blocklist.MatchedRuleID} />
                    <Row label="Matched Friendly Name" value={data.blocklist.MatchedFriendlyName} />
                    <p className="text-xs text-muted mt-2">No SHA256 match does not establish safety. Blocklist comparison may only cover SHA256 deny rules.</p>
                  </div>
                ) : <p className="text-sm text-muted">No blocklist record found for this driver.</p>}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Risk Assessment</CardTitle></CardHeader>
              <CardContent>
                {data.risk ? (
                  <div>
                    <div className="flex flex-wrap gap-2 mb-2">
                      <Badge tone={statusTone(String(data.risk.RiskCategory || ""))}>{String(data.risk.RiskCategory || "—")}</Badge>
                      <Badge tone={String(data.risk.HumanReviewRequired) === "YES" ? "yellow" : "gray"}>Review: {String(data.risk.HumanReviewRequired || "—")}</Badge>
                      <Badge tone={String(data.risk.ConfirmedVulnerable) === "YES" ? "red" : "green"}>Confirmed Vulnerable: {String(data.risk.ConfirmedVulnerable || "—")}</Badge>
                    </div>
                    <Row label="Risk Priority Score" value={data.risk.RiskPriorityScore} />
                    <Row label="Risk Reason" value={data.risk.RiskAssessmentReason} />
                    <Row label="Blocklist Assessment" value={data.risk.BlocklistAssessment} />
                    <Row label="CVE Assessment" value={data.risk.DriverLevelCVEAssessment} />
                    <Row label="CVE Evidence Summary" value={data.risk.CVEEvidenceSummary} />
                    <Row label="CVE IDs (risk record)" value={data.risk.CVEIDs} />
                    <p className="text-xs text-muted mt-2">Risk score is a research prioritisation score, not verified probability of exploitation.</p>
                  </div>
                ) : <p className="text-sm text-muted">No risk assessment record found for this driver.</p>}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Related CVE Records ({(data as any).cve_records.length})</CardTitle></CardHeader>
            <CardContent>
              {(data as any).cve_records.length === 0 ? <p className="text-sm text-muted">No NVD/CVE records linked to this driver in available outputs.</p> : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs">
                    <thead className="text-muted"><tr className="border-b border-border"><th className="text-left py-2 pr-3">CVE</th><th className="text-left py-2 pr-3">Severity</th><th className="text-left py-2 pr-3">CVSS</th><th className="text-left py-2 pr-3">Status</th><th className="text-left py-2">Description</th></tr></thead>
                    <tbody className="divide-y divide-border/60">
                      {(data as any).cve_records.slice(0, 50).map((r: any, i: number) => (
                        <tr key={i}>
                          <td className="py-2 pr-3">{r.NVD_URL ? <a className="text-primary hover:underline" href={String(r.NVD_URL)} target="_blank" rel="noreferrer">{String(r.CVE_ID)}</a> : String(r.CVE_ID || "—")}</td>
                          <td className="py-2 pr-3"><Badge tone={statusTone(String(r.Severity || ""))}>{String(r.Severity || "—")}</Badge></td>
                          <td className="py-2 pr-3">{String(r.CVSSScore || "—")}</td>
                          <td className="py-2 pr-3 text-slate-300">{String(r.ValidationStatus || r.VulnerabilityStatus || "—")}</td>
                          <td className="py-2 text-slate-300 whitespace-normal min-w-[280px]">{String(r.Description || "").slice(0, 220)}{String(r.Description||"").length>220?"…":""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {(data as any).cve_records.length > 50 && <p className="text-xs text-muted mt-2">Showing first 50 of {(data as any).cve_records.length} records.</p>}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Driver-Level Evidence ({(data as any).evidence_records.length})</CardTitle></CardHeader>
            <CardContent>
              {(data as any).evidence_records.length === 0 ? <p className="text-sm text-muted">No driver-level evidence records linked to this driver.</p> : (
                <div className="space-y-3">
                  {(data as any).evidence_records.map((r: any, i: number) => (
                    <div key={i} className="rounded-md border border-border bg-bg2/40 p-4">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className="text-sm font-medium text-text">{String(r.CVE_ID || "—")}</span>
                        <Badge tone={statusTone(String(r.DriverLevelAssessment || ""))}>{String(r.DriverLevelAssessment || "—")}</Badge>
                        <Badge tone={String(r.ConfirmedVulnerable) === "YES" ? "red" : "green"}>Confirmed: {String(r.ConfirmedVulnerable || "NO")}</Badge>
                        <Badge tone={String(r.HumanReviewRequired) === "YES" ? "yellow" : "gray"}>Review: {String(r.HumanReviewRequired || "—")}</Badge>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 text-xs">
                        <Row label="CVE Referenced Driver Files" value={r.CVEReferencedDriverFiles} />
                        <Row label="Driver Component Assessment" value={r.DriverComponentAssessment} />
                        <Row label="Product Version Assessment" value={r.ProductVersionAssessment} />
                        <Row label="Product Version Evidence" value={r.ProductVersionEvidence} />
                        <Row label="Driver File Version (recorded)" value={r.DriverFileVersionRecorded} />
                        <Row label="Product Version Used For Comparison" value={r.ProductVersionUsedForComparison} />
                      </div>
                      <Row label="Evidence Note" value={r.DriverLevelEvidenceNote} />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
