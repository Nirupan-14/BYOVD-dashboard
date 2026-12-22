import type { BlocklistResponse, BlocklistRunDetailResponse, BlocklistRunsResponse, CveAnalysisResponse, CveRunDetailResponse, CveRunsResponse, DataStatusResponse, DriverDetailResponse, DriverEvidenceDetailResponse, DriverEvidenceResponse, DriverInventoryPageResponse, DriverInventoryResponse, OverviewResponse, RiskAssessmentResponse, RiskAssessmentRunResponse, RiskAssessmentRunsResponse } from "./types";

const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export function preferredSourceScope(): "current_device" | "project_csv" {
  if (typeof window === "undefined") return "project_csv";
  const ua = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = (ua.userAgentData?.platform || navigator.platform || "").toLowerCase();
  return platform.includes("win") ? "current_device" : "project_csv";
}

async function apiGet<T>(path: string, params?: Record<string, string | number | undefined | null>): Promise<T> {
  const url = new URL(path, BASE);
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v) !== "") url.searchParams.set(k, String(v));
    });
  }
  let res: Response;
  try {
    res = await fetch(url.toString(), { cache: "no-store" });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Network error";
    throw new Error(`Cannot reach backend API at ${url.origin} (${msg}). Ensure FastAPI is running on ${BASE}.`);
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try { const j = await res.json(); detail = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail || detail); } catch { /* ignore */ }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = new URL(path, BASE);
  let res: Response;
  try {
    res = await fetch(url.toString(), init);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Network error";
    throw new Error(`Cannot reach backend API at ${url.origin} (${msg}). Ensure FastAPI is running on ${BASE}.`);
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const j = await res.json();
      detail = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail || detail);
    } catch { /* ignore */ }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return requestJson<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function apiPut<T>(path: string, body: unknown): Promise<T> {
  return requestJson<T>(path, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return requestJson<T>(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export type AIStatus = { provider: string; model: string; configured: boolean; enabled: boolean; base_url: string; message: string; };
export type AICitation = { source: string; ref: string; note: string };
export type AIEvidence = {
  source: string; label: string; record: Record<string, unknown>; source_file?: string | null; source_last_modified?: string | null;
  driver_name?: string | null; sha256?: string | null; cve_id?: string | null;
  assessment_status?: string | null; evidence_limitation?: string[]; human_review_required?: boolean;
};
export type AIResponse = {
  answer: string; evidence: AIEvidence[]; citations: AICitation[]; driver: Record<string, unknown> | null;
  cves: Record<string, unknown>[]; risk: Record<string, unknown> | null; blocklist: Record<string, unknown> | null;
  limitations: string[]; warnings: string[]; human_review_required: boolean; provider: string; model: string; mode: string; grounded: boolean;
};
export type ReportType =
  | "executive_summary" | "driver_inventory" | "microsoft_blocklist" | "nvd_cve_analysis"
  | "driver_level_evidence" | "risk_assessment" | "monitoring_history" | "alerts_notifications"
  | "driver_investigation";
export type ReportRequest = { report_type: ReportType; driver_identifier?: string };
export type ReportEvidenceRecord = {
  source_file: string; source: string; driver_identifier: string; driver_name: string | null;
  sha256: string | null; cve_id: string | null; assessment_status: string;
  evidence_limitation: string[]; human_review_required: boolean; record: Record<string, unknown>;
};
export type GeneratedReport = {
  metadata: { report_type: ReportType; title: string; generated_at: string; project: string; dashboard_data_source: string; driver_identifier?: string };
  scope: Record<string, unknown>; summary: Record<string, number | null>;
  data_sources: { source: string; filename: string; available: boolean; row_count: number; last_modified: string | null; error: string | null }[];
  evidence: { source: string; filename: string; available: boolean; row_count: number; records: ReportEvidenceRecord[] }[];
  discrepancies: Record<string, unknown>[]; limitations: string[]; warnings: string[]; human_review_required: boolean;
};
export type EDRProviderStatus = {
  provider: "defender" | "crowdstrike" | "sentinelone";
  display_name: string;
  state: "DISABLED" | "NOT_CONFIGURED" | "ENABLED" | "CONNECTED" | "ERROR";
  enabled: boolean;
  configured: boolean;
  connected: boolean;
  message: string;
  last_synced_at: string | null;
};
export type EDRStatusResponse = { providers: EDRProviderStatus[] };
export type EDRSyncResponse = {
  provider: string;
  state: string;
  synced_at: string;
  devices: Record<string, unknown>[];
  alerts: Record<string, unknown>[];
  devices_retrieved: number;
  alerts_retrieved: number;
  truncated: boolean;
  message: string;
};
export type SIEMStatusResponse = {
  enabled: boolean;
  configured: boolean;
  provider: string | null;
  state: "DISABLED" | "NOT_CONFIGURED" | "ENABLED" | "CONNECTED" | "ERROR";
  message: string;
  last_delivery_at: string | null;
  pending_or_failed: number;
};
export type SIEMDelivery = {
  delivery_id: string;
  alert_id: string;
  provider: string;
  status: string;
  attempts: number;
  created_at: string;
  updated_at: string;
  message: string;
  external_id: string | null;
};
export type SIEMDeliveryListResponse = { items: SIEMDelivery[]; total: number };

export const api = {
  health: () => apiGet<{ status: string; sources_available: number; sources_total: number }>(`/api/health`),
  overview: () => apiGet<OverviewResponse>(`/api/overview`),
  drivers: (p: Record<string, string | number>) => apiGet<DriverInventoryPageResponse>(`/api/drivers`, p),
  driverInventory: () => apiGet<DriverInventoryResponse>(`/api/drivers/inventory`),
  driverScanStatus: () => apiGet<DriverInventoryResponse>(`/api/drivers/scan/status`),
  driverScan: (scanId: string) => apiGet<Record<string, unknown>>(`/api/drivers/scan/${encodeURIComponent(scanId)}`),
  scanDrivers: () => apiPost<DriverInventoryResponse>(`/api/drivers/scan`),
  cancelDriverScan: (scanId?: string) => apiPost<{ cancel_requested: boolean; message: string }>(
    scanId ? `/api/drivers/scan/${encodeURIComponent(scanId)}/cancel` : `/api/drivers/scan/cancel`,
  ),
  driverInventoryExportUrl: (source = "current_device") => new URL(`/api/drivers/inventory/export?source=${encodeURIComponent(source)}`, BASE).toString(),
  driver: (id: string) => apiGet<DriverDetailResponse>(`/api/drivers/${encodeURIComponent(id)}`),
  blocklist: (p: Record<string, string | number>) => apiGet<BlocklistResponse>(`/api/blocklist`, p),
  blocklistSummary: () => apiGet<Omit<BlocklistResponse, "items" | "total" | "page" | "page_size" | "total_pages" | "charts">>(`/api/blocklist/summary`),
  analyzeBlocklist: () => apiPost<BlocklistResponse>(`/api/blocklist/analyze`),
  blocklistRuns: (limit = 50) => apiGet<BlocklistRunsResponse>(`/api/blocklist/runs`, { limit }),
  blocklistRun: (runId: string, params?: Record<string, string | number>) => apiGet<BlocklistRunDetailResponse>(`/api/blocklist/runs/${encodeURIComponent(runId)}`, params),
  blocklistExportUrl: (source = "current_device") => new URL(`/api/blocklist/export?source=${encodeURIComponent(source)}`, BASE).toString(),
  cves: (p: Record<string, string | number>) => apiGet<CveAnalysisResponse>(`/api/cves`, p),
  cveSummary: () => apiGet<Omit<CveAnalysisResponse, "items" | "total" | "page" | "page_size" | "total_pages">>(`/api/cves/summary`),
  analyzeCves: () => apiPost<CveAnalysisResponse>(`/api/cves/analyze`),
  cveRuns: (limit = 50) => apiGet<CveRunsResponse>(`/api/cves/runs`, { limit }),
  cveRun: (runId: string, params?: Record<string, string | number>) => apiGet<CveRunDetailResponse>(`/api/cves/runs/${encodeURIComponent(runId)}`, params),
  cveDriverEvidence: (driverId: string) => apiGet<{ device: import("./types").DriverDeviceInfo | null; analysis_status: string; driver_id: string; items: import("./types").CveResult[]; total: number }>(`/api/cves/driver/${encodeURIComponent(driverId)}`),
  cveExportUrl: (source = "current_device") => new URL(`/api/cves/export?source=${encodeURIComponent(source)}`, BASE).toString(),
  evidence: (p: Record<string, string | number | undefined>) => apiGet<DriverEvidenceResponse>(`/api/evidence`, p),
  evidenceSummary: () => apiGet<Omit<DriverEvidenceResponse, "items" | "total" | "page" | "page_size" | "total_pages">>(`/api/evidence/summary`),
  evidenceDriver: (driverId: string) => apiGet<DriverEvidenceDetailResponse>(`/api/evidence/driver/${encodeURIComponent(driverId)}`),
  evidenceExportUrl: () => new URL(`/api/evidence/export`, BASE).toString(),
  risk: (p: Record<string, string | number | undefined>) => apiGet<RiskAssessmentResponse>(`/api/risk`, p),
  riskSummary: () => apiGet<Omit<RiskAssessmentResponse, "items" | "total" | "page" | "page_size" | "total_pages">>(`/api/risk/summary`),
  assessRisk: () => apiPost<RiskAssessmentResponse>(`/api/risk/assess`),
  riskRuns: (limit = 50) => apiGet<RiskAssessmentRunsResponse>(`/api/risk/runs`, { limit }),
  riskRun: (runId: string, params?: Record<string, string | number | undefined>) => apiGet<RiskAssessmentRunResponse>(`/api/risk/runs/${encodeURIComponent(runId)}`, params),
  riskDriver: (driverId: string) => apiGet<{found:boolean;driver_id:string;items:Record<string, any>[];total:number;analysis_status:string;is_fresh:boolean;latest_analysis:Record<string, any>|null;warnings:string[]}>(`/api/risk/driver/${encodeURIComponent(driverId)}`),
  riskExportUrl: () => new URL(`/api/risk/export`, BASE).toString(),
  dataStatus: () => apiGet<DataStatusResponse>(`/api/data-status`),
  dashboardSnapshot: () => apiGet<import("./types").DashboardSnapshotResponse>(`/api/dashboard-snapshot`),
  refresh: async () => {
    const res = await fetch(new URL(`/api/refresh`, BASE).toString(), { method: "POST" });
    if (!res.ok) throw new Error("Refresh failed");
    return res.json();
  },
  aiStatus: () => apiGet<AIStatus>(`/api/ai/status`),
  aiChat: (body: { question: string; driver?: string; sha256?: string; cve_id?: string; history?: {role:string;content:string}[] }) => apiPost<AIResponse>(`/api/ai/chat`, body),
  aiInvestigate: (body: { driver?: string; sha256?: string; cve_id?: string; question?: string; history?: {role:string;content:string}[] }) => apiPost<AIResponse>(`/api/ai/investigate`, body),
  aiReport: (body: { driver?: string; sha256?: string; cve_id?: string; report_type?: string; question?: string; history?: {role:string;content:string}[] }) => apiPost<AIResponse>(`/api/ai/report`, body),
  generateReport: (body: ReportRequest) => apiPost<GeneratedReport>(`/api/reports/generate`, body),
  exportGeneratedReport: async (body: ReportRequest, format: "csv" | "json" | "pdf") => {
    const url = new URL(`/api/reports/export`, BASE);
    url.searchParams.set("format", format);
    const res = await fetch(url.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      let detail = `Request failed (${res.status})`;
      try { const json = await res.json(); detail = json.detail || detail; } catch { /* ignore */ }
      throw new Error(detail);
    }
    const disposition = res.headers.get("content-disposition") || "";
    const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || `byovd_report.${format}`;
    return { blob: await res.blob(), filename };
  },
  monitorStatus: () => apiGet<import("./types").MonitorStatus>(`/api/monitor/status`),
  monitorConfig: () => apiGet<import("./types").MonitorConfig>(`/api/monitor/config`),
  monitorUpdateConfig: (body: { interval_seconds?: number }) => apiPut<import("./types").MonitorConfigUpdateResponse>(`/api/monitor/config`, body),
  monitorStart: () => apiPost<import("./types").MonitorActionResponse>(`/api/monitor/start`),
  monitorStop: () => apiPost<import("./types").MonitorActionResponse>(`/api/monitor/stop`),
  monitorPause: () => apiPost<import("./types").MonitorActionResponse>(`/api/monitor/pause`),
  monitorResume: () => apiPost<import("./types").MonitorActionResponse>(`/api/monitor/resume`),
  monitorRun: () => apiPost<import("./types").MonitorActionResponse>(`/api/monitor/run`),
  monitorRuns: (limit = 20) => apiGet<import("./types").MonitorRunsResponse>(`/api/monitor/runs`, { limit }),
  monitorRunDetail: (runId: string) => apiGet<import("./types").MonitorRunDetailResponse>(`/api/monitor/runs/${encodeURIComponent(runId)}`),
  monitorLogs: (params?: { run_id?: string; tail_lines?: number }) => apiGet<import("./types").MonitorLogsResponse>(`/api/monitor/logs`, params),
  monitorDrivers: (params?: { run_id?: string; limit?: number }) => apiGet<import("./types").MonitorDriversResponse>(`/api/monitor/drivers`, params),
  monitorComparisonLatest: () => apiGet<import("./types").ComparisonResponse>(`/api/monitor/comparisons/latest`),
  monitorComparisonHistory: (limit = 10) => apiGet<import("./types").ComparisonHistoryResponse>(`/api/monitor/comparisons/history`, { limit }),
  monitorCompareRuns: (params: { base_run_id: string; target_run_id: string; driver?: string }) => apiGet<import("./types").ComparisonResponse>(`/api/monitor/comparisons`, params),
  monitorCompareDriver: (params: { driver: string; base_run_id?: string; target_run_id?: string }) => apiGet<import("./types").ComparisonResponse>(`/api/monitor/comparisons/driver`, params),
  alerts: (params?: Record<string, string | number | undefined>) => apiGet<import("./types").AlertListResponse>(`/api/alerts`, params),
  alertSummary: () => apiGet<import("./types").AlertSummaryResponse>(`/api/alerts/summary`),
  alertHistory: (limit = 100) => apiGet<import("./types").AlertHistoryResponse>(`/api/alerts/history`, { limit }),
  alert: (id: string) => apiGet<{found:boolean; alert?: import("./types").AlertRecord; message?: string}>(`/api/alerts/${encodeURIComponent(id)}`),
  alertAcknowledge: (id: string, note?: string) => apiPatch<import("./types").AlertRecord>(`/api/alerts/${encodeURIComponent(id)}/acknowledge`, note ? { note } : {}),
  alertResolve: (id: string, note?: string) => apiPatch<import("./types").AlertRecord>(`/api/alerts/${encodeURIComponent(id)}/resolve`, note ? { note } : {}),
  edrStatus: () => apiGet<EDRStatusResponse>(`/api/integrations/edr/status`),
  edrSync: (provider: EDRProviderStatus["provider"]) => apiPost<EDRSyncResponse>(`/api/integrations/edr/${provider}/sync?limit=50`),
  siemStatus: () => apiGet<SIEMStatusResponse>(`/api/integrations/siem/status`),
  siemDeliveries: (limit = 50) => apiGet<SIEMDeliveryListResponse>(`/api/integrations/siem/deliveries`, { limit }),
  siemForward: (alertId: string) => apiPost<SIEMDelivery>(`/api/integrations/siem/forward`, { alert_id: alertId }),
  exportUrl: (source: string) => new URL(`/api/reports/export?source=${encodeURIComponent(source)}`, BASE).toString(),
  driverReportUrl: (id: string) => new URL(`/api/reports/driver/${encodeURIComponent(id)}`, BASE).toString(),
};
