export type Primitive = string | number | boolean | null;
export type SourceHealthState =
  | "AVAILABLE_WITH_RECORDS"
  | "AVAILABLE_EMPTY"
  | "MISSING"
  | "UNREADABLE"
  | "INVALID_FORMAT"
  | "STALE"
  | "INCOMPLETE";

export interface ChartPoint { name: string; value: number; }

export interface DataSourceStatus {
  key: string;
  label: string;
  group?: string;
  filename?: string | null;
  path?: string;
  exists?: boolean;
  available: boolean;
  health_state?: SourceHealthState;
  status_message?: string;
  row_count: number;
  columns: string[];
  last_modified: string | null;
  analysis_executed_at?: string | null;
  stale?: boolean;
  error: string | null;
}

export interface OverviewKpis {
  total_discovered_drivers: number;
  running_drivers: number;
  stopped_drivers: number;
  drivers_with_valid_sha256: number;
  drivers_with_missing_or_invalid_sha256: number;
  drivers_with_missing_files: number;
  total_unique_cves: number;
  total_cve_records: number;
  validated_unique_cves: number;
  potential_cve_driver_matches: number;
  confirmed_driver_vulnerabilities: number;
  potential_blocklist_matches: number;
  drivers_requiring_manual_review: number;
  drivers_with_incomplete_evidence: number;
  nvd_candidate_records: number;
  cve_evidence_records: number;
  driver_level_evidence_records: number;
  drivers_requiring_investigation: number;
}

export interface OverviewPipelineStage {
  key: string;
  label: string;
  source_file: string | null;
  available: boolean;
  record_count: number | null;
  status_counts: Record<string, number>;
  note?: string | null;
}

export interface OverviewResponse {
  kpis: OverviewKpis;
  charts: any;
  metric_availability: Record<string, boolean>;
  risk_distribution: {
    available: boolean;
    record_count: number | null;
    categories: ChartPoint[];
    note: string;
  };
  blocklist_overview: {
    available: boolean;
    drivers_analyzed: number | null;
    potential_hash_matches: number | null;
    no_match_records: number | null;
    missing_or_invalid_hashes: number | null;
    hash_rules_available: boolean;
    hash_rules_count: number | null;
    hash_rules_note: string;
    interpretation: string;
  };
  cve_pipeline: {
    stages: OverviewPipelineStage[];
    reconciliation: {
      status: "reconciled" | "discrepancy" | "unavailable" | string;
      checks: { name: string; status: string; details: string }[];
      warnings: string[];
      interpretation: string;
    };
  };
  recent_high_risk?: Record<string, string>[];
  last_refreshed: string | null;
  data_sources: DataSourceStatus[];
  monitoring_run?: MonitoringRunMetadata | null;
  latest_monitoring_run?: MonitoringRunMetadata | null;
  latest_analysis_run?: MonitoringRunMetadata | null;
  latest_analysis_attempt?: MonitoringRunMetadata | null;
  device_inventory?: (DriverInventoryMetadata & { available: boolean }) | null;
  dashboard_data_source?: "monitoring" | "canonical" | string;
  dashboard_data_message?: string | null;
  warnings: { level: string; code: string; message: string; context?: Record<string, unknown> }[];
  notes?: any[];
}

export interface MonitoringRunMetadata {
  run_id?: string | null;
  scan_time?: string | null;
  platform?: string | null;
  status?: string | null;
  source?: string | null;
  hostname?: string | null;
}

export interface PaginatedResponse<T = any> {
  items: T[];
  summary?: any;
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  mismatches?: any[];
  charts?: any;
  notes?: any[];
  details?: any;
}

export interface DriverEvidenceRecord extends Record<string, any> {
  Name: string;
  DisplayName: string;
  ResolvedPath: string;
  SHA256: string;
  CompanyName: string;
  ProductName: string;
  FileVersion: string;
  SignatureStatus: string;
  CVEIDs: string;
  CVESeverity: string;
  EvidenceClassification: string;
  ValidationStatus: string;
  EvidenceStatus: string;
  HumanReviewRequired: string;
  BlocklistMatch: string;
}

export interface DriverEvidenceSummary {
  total_drivers: number;
  drivers_with_evidence: number;
  driver_level_evidence: number;
  product_level_matches: number;
  vendor_level_matches: number;
  different_component_matches: number;
  insufficient_evidence: number;
  no_relevant_matches: number;
  missing_metadata: number;
  missing_or_invalid_sha256: number;
  blocklist_hash_matches: number;
}

export interface DriverEvidenceResponse extends PaginatedResponse<DriverEvidenceRecord> {
  data_source: string;
  source_scope?: "project_csv" | "current_device" | string;
  source_file?: string | null;
  source_record_count?: number | null;
  last_refreshed?: string | null;
  assessment_options?: string[];
  analysis_status: string;
  is_fresh: boolean;
  device: DriverDeviceInfo | null;
  inventory_scan: DriverScanMetadata | null;
  blocklist_analysis: Record<string, any> | null;
  cve_analysis: Record<string, any> | null;
  summary: DriverEvidenceSummary;
  warnings: string[];
  notes: string[];
}

export interface DriverEvidenceDetailResponse {
  found: boolean;
  driver_id: string;
  items: DriverEvidenceRecord[];
  total: number;
  analysis_status: string;
  is_fresh: boolean;
  device: DriverDeviceInfo | null;
  inventory_scan: DriverScanMetadata | null;
  blocklist_analysis: Record<string, any> | null;
  cve_analysis: Record<string, any> | null;
  warnings: string[];
}

export interface RiskAssessmentSummary {
  total_drivers_assessed: number;
  drivers_requiring_investigation?: number;
  confirmed_vulnerable_drivers: number;
  drivers_requiring_human_review: number;
  critical_priority: number;
  high_priority: number;
  medium_priority: number;
  low_priority: number;
  incomplete_evidence: number;
  no_direct_risk_signal: number;
}

export interface RiskAssessmentResponse extends PaginatedResponse<Record<string, any>> {
  analysis_status: string;
  is_fresh: boolean;
  data_source: string;
  source_scope?: "project_csv" | "current_device" | string;
  source_file?: string | null;
  source_record_count?: number | null;
  last_refreshed?: string | null;
  device: DriverDeviceInfo | null;
  inventory_scan: DriverScanMetadata | null;
  latest_analysis: Record<string, any> | null;
  latest_attempt: Record<string, any> | null;
  summary: RiskAssessmentSummary | null;
  upstream: Record<string, any>;
  warnings: string[];
  interpretation_note: string;
}

export interface RiskAssessmentRunsResponse {
  device: DriverDeviceInfo | null;
  items: Record<string, any>[];
  total: number;
}

export interface RiskAssessmentRunResponse extends PaginatedResponse<Record<string, any>> {
  run: Record<string, any>;
  is_current_inventory: boolean;
}

export interface DriverDeviceInfo {
  device_id: string;
  hostname: string;
  windows_version: string;
  windows_version_number: string;
  windows_build: string;
  architecture: string;
}

export interface DriverScanMetadata {
  run_id: string;
  status: string;
  started_at: string;
  completed_at: string | null;
  error?: string | null;
  current_stage?: string | null;
  duration_seconds?: number;
  drivers_discovered?: number;
  progress?: {
    drivers_total?: number | null;
    drivers_processed?: number;
    metadata_successful?: number;
    metadata_errors?: number;
    current_driver?: string | null;
  };
  metadata?: {
    drivers_discovered?: number;
    drivers_processed?: number;
    metadata_successful?: number;
    metadata_errors?: number;
  };
  stages?: Record<string, {
    status?: string;
    started_at?: string | null;
    completed_at?: string | null;
    duration_seconds?: number | null;
    error?: string | null;
  }>;
  analysis_pipeline?: {
    status: string;
    inventory_scan_id?: string;
    current_stage?: string | null;
    error?: string | null;
    stages?: Record<string, { status?: string; error?: string | null }>;
  };
}

export interface DriverInventorySummary {
  total: number;
  running: number;
  stopped: number;
  missing_paths: number;
  hashes_available: number;
  hashes_missing: number;
}

export interface DriverInventoryMetadata {
  data_source: string;
  source_scope?: string;
  source_file?: string | null;
  source_record_count?: number | null;
  scan_status: string;
  device: DriverDeviceInfo | null;
  latest_scan: DriverScanMetadata | null;
  latest_attempt: DriverScanMetadata | null;
  current_scan_id?: string | null;
  last_successful_scan_at: string | null;
  inventory_freshness?: "current" | "stale" | "not_scanned" | "unavailable" | string;
  is_stale?: boolean | null;
  scan_freshness_hours?: number | null;
  summary: DriverInventorySummary;
  error: string | null;
  last_refreshed?: string | null;
  notes?: string[];
  warnings?: string[];
}

export type DriverInventoryPageResponse = Omit<PaginatedResponse<Record<string, string>>, "summary"> & DriverInventoryMetadata;

export interface DriverInventoryResponse extends DriverInventoryMetadata {
  drivers: Record<string, string>[];
}

export interface BlocklistResult extends Record<string, string> {
  Name: string;
  DisplayName: string;
  DriverPath: string;
  CompanyName: string;
  FileVersion: string;
  SHA256: string;
  SignatureStatus: string;
  MatchFound: "true" | "false" | "unknown" | string;
  AnalysisStatus: "MATCH_FOUND" | "NO_MATCH_FOUND" | "MISSING_OR_INVALID_SHA256" | "ANALYSIS_ERROR" | string;
  MatchedRuleID: string;
  MatchedFriendlyName: string;
  Error: string;
}

export interface BlocklistAnalysisRun {
  run_id: string;
  status: string;
  started_at: string;
  completed_at: string | null;
  device: DriverDeviceInfo;
  inventory_scan_id: string | null;
  inventory_scan_completed_at: string | null;
  data_source: string;
  summary?: {
    total_analyzed: number;
    matches: number;
    no_matches: number;
    missing_or_invalid_sha256: number;
    analysis_errors: number;
    potential_matches?: number;
    no_match?: number;
  };
  error?: string;
}

export interface BlocklistResponse extends PaginatedResponse<BlocklistResult> {
  data_source: string;
  source_scope?: string;
  source_file?: string | null;
  source_record_count?: number | null;
  analysis_status: "success" | "stale" | "failed" | "not_analyzed" | "no_inventory" | "unsupported" | string;
  is_fresh: boolean;
  device: DriverDeviceInfo | null;
  inventory_scan: { run_id: string; completed_at: string | null } | null;
  results_inventory_scan_id?: string | null;
  latest_analysis: BlocklistAnalysisRun | null;
  latest_attempt: BlocklistAnalysisRun | null;
  summary: {
    total_analyzed: number;
    matches: number;
    no_matches: number;
    missing_or_invalid_sha256: number;
    analysis_errors: number;
    potential_matches?: number;
    no_match?: number;
  };
  charts: { analysis_status: ChartPoint[] };
  error: string | null;
  interpretation_note: string;
  last_refreshed?: string | null;
  notes?: string[];
  warnings?: string[];
}

export interface BlocklistRunsResponse {
  device: DriverDeviceInfo | null;
  items: BlocklistAnalysisRun[];
  total: number;
}

export interface BlocklistRunDetailResponse extends PaginatedResponse<BlocklistResult> {
  run: BlocklistAnalysisRun;
  is_current: boolean;
}

export interface CveResult extends Record<string, string> {
  DriverName: string;
  DriverSHA256: string;
  CVE_ID: string;
  CVSSScore: string;
  Severity: string;
  MatchClassification: string;
  ValidationStatus: string;
  ApplicabilityStatus: string;
  HumanReviewRequired: string;
  ConfirmedVulnerable: string;
}

export interface CveSearchTermOutcome {
  search_term: string;
  outcome: "SEARCHED" | "FAILED" | "NOT_SEARCHED_TERM_LIMIT" | "NOT_SEARCHED_NETWORK_LIMIT";
  source: "CACHE" | "NVD" | "";
  match_count: number | null;
  error: string;
}

export interface CveDriverSearchOutcome {
  inventory_record_id: string;
  inventory_record_index: number;
  inventory_scan_id: string;
  driver_name: string;
  driver_path: string;
  driver_sha256: string;
  metadata_status: string;
  metadata_error: string;
  hash_status: string;
  row_outcome: string;
  search_terms: string;
  searched_search_terms: string;
  unsearched_search_terms: string;
  unsearched_search_reason: string;
  search_outcome: string;
  search_coverage: string;
  search_source: string;
  failed_search_terms: string;
  term_outcomes: CveSearchTermOutcome[];
}

export interface CveCoverage {
  accounting_version?: number;
  status: string;
  inventory_scan_id?: string;
  total_inventory_records?: number;
  row_outcome_counts?: Record<string, number>;
  driver_term_outcome_counts?: Record<string, number>;
  searched_driver_records?: number;
  partially_searched_driver_records?: number;
  not_searched_driver_records?: number;
  matched_driver_records?: number;
  searched_no_match_driver_records?: number;
  partially_searched_no_match_driver_records?: number;
  no_search_term_driver_records?: number;
  missing_metadata_driver_records?: number;
  analysis_failed_driver_records?: number;
  failed_search_driver_records?: number;
  missing_hash_driver_records?: number;
  incomplete_metadata_driver_records?: number;
  term_limit_driver_records?: number;
  network_request_limit_driver_records?: number;
  search_limit_reached?: boolean;
  network_request_limit_reached?: boolean;
  outcomes_file?: string;
  driver_outcomes?: CveDriverSearchOutcome[];
}

export interface CveAnalysisRun {
  run_id: string;
  status: string;
  started_at: string;
  completed_at: string | null;
  device: DriverDeviceInfo;
  inventory_scan_id: string | null;
  inventory_scan_completed_at: string | null;
  data_source: string;
  summary?: Record<string, number>;
  coverage?: CveCoverage;
  cache_info?: Record<string, string | number>;
  error?: string;
}

export interface CveAnalysisResponse extends PaginatedResponse<CveResult> {
  data_source: string;
  source_scope?: string;
  source_file?: string | null;
  source_record_count?: number | null;
  analysis_status: "success" | "stale" | "failed" | "not_analyzed" | "no_inventory" | "unsupported" | string;
  is_fresh: boolean;
  device: DriverDeviceInfo | null;
  inventory_scan: { run_id: string; completed_at: string | null } | null;
  results_inventory_scan_id: string | null;
  latest_analysis: CveAnalysisRun | null;
  latest_attempt: CveAnalysisRun | null;
  last_successful_analysis_at: string | null;
  summary: {
    total_drivers_analyzed: number;
    total_cve_records: number;
    unique_cves: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    drivers_requiring_human_review: number;
    product_level_matches: number;
    vendor_level_matches: number;
    driver_level_evidence: number;
    different_component_matches: number;
    insufficient_evidence: number;
    analysis_errors: number;
    confirmed_vulnerabilities: number;
  };
  coverage: CveCoverage | null;
  cache_info: Record<string, string | number> | null;
  error: string | null;
  interpretation_note: string;
  last_refreshed?: string | null;
  notes?: string[];
  warnings?: string[];
}

export interface CveRunsResponse {
  device: DriverDeviceInfo | null;
  items: CveAnalysisRun[];
  total: number;
}

export interface CveRunDetailResponse extends PaginatedResponse<CveResult> {
  run: CveAnalysisRun;
  is_current: boolean;
}

export interface DriverDetailResponse {
  driver: any;
  warnings?: any[];
  match_basis?: any;
  blocklist: Record<string, unknown> | null;
  cves: Record<string, unknown>[];
  cve_records?: Record<string, unknown>[];
  evidence: Record<string, unknown>[];
  evidence_records?: Record<string, unknown>[];
  risk: Record<string, unknown> | null;
}

export interface DataStatusResponse {
  project_root: string;
  sources: DataSourceStatus[];
  last_refreshed: string | null;
  monitoring_run?: MonitoringRunMetadata | null;
  latest_monitoring_run?: MonitoringRunMetadata | null;
  dashboard_data_source?: "monitoring" | "canonical" | string;
  dashboard_data_message?: string | null;
  warnings: { level: string; code: string; message: string; context?: Record<string, unknown> }[];
}

export interface DashboardSnapshotResponse {
  dashboard_run: MonitoringRunMetadata | null;
  latest_run: MonitoringRunMetadata | null;
  source: "monitoring" | "canonical" | string;
  message: string | null;
}

export interface AIStatus {
  provider: string;
  model: string;
  configured: boolean;
  enabled: boolean;
  base_url: string;
  message: string;
}

export interface AICitation {
  source: string;
  ref: string;
  note: string;
}

export interface AIEvidence {
  source: string;
  label: string;
  record: Record<string, unknown>;
  source_file?: string | null;
  source_last_modified?: string | null;
  driver_name?: string | null;
  sha256?: string | null;
  cve_id?: string | null;
  assessment_status?: string | null;
  evidence_limitation?: string[];
  human_review_required?: boolean;
}

export interface AIResponse {
  answer: string;
  evidence: AIEvidence[];
  citations: AICitation[];
  driver: Record<string, unknown> | null;
  cves: Record<string, unknown>[];
  risk: Record<string, unknown> | null;
  blocklist: Record<string, unknown> | null;
  limitations: string[];
  warnings: string[];
  human_review_required: boolean;
  provider: string;
  model: string;
  mode: string;
  grounded: boolean;
}

export interface MonitorStatus {
  state: "stopped" | "running" | "paused" | string;
  scheduler_state?: string;
  scan_state?: "idle" | "running" | "stopping" | string;
  worker_state?: "idle" | "running" | "stopping" | string;
  worker_alive: boolean;
  monitoring_state?: "RUNNING" | "STOPPED" | "FAILED" | "STALE" | "INCOMPLETE" | string;
  scan_stop_requested?: boolean;
  runs_started?: number;
  interval_seconds: number;
  current_run_id?: string | null;
  last_run_id?: string | null;
  last_error?: string | null;
  started_at?: string | null;
  last_completed_at?: string | null;
  runs_dir: string;
  canonical_outputs_preserved: boolean;
  nvd_cache_preserved: boolean;
  platform: string;
  device_name?: string | null;
  os_name?: string | null;
  os_version?: string | null;
  alert_evaluation_state?: string | null;
  alert_evaluation_message?: string | null;
  alert_evaluation_updated_at?: string | null;
}

export interface MonitorActionResponse extends MonitorStatus {
  ok: boolean;
  message: string;
}

export interface MonitorStageConfig {
  name: string;
  script: string;
  windows_only: boolean;
  timeout_seconds: number;
  description: string;
}

export interface MonitorConfig {
  interval_seconds: number;
  autostart_enabled: boolean;
  runs_dir: string;
  state_dir: string;
  project_root: string;
  stop_on_failure: boolean;
  platform: string;
  canonical_outputs_preserved: boolean;
  nvd_cache_preserved: boolean;
  alert_evaluation?: Record<string, unknown> | null;
  stages: MonitorStageConfig[];
}

export interface MonitorConfigUpdateResponse {
  ok: boolean;
  message: string;
  config: MonitorConfig;
  status: MonitorStatus;
}

export interface MonitorRun {
  run_id?: string | null;
  mode?: string | null;
  status?: string | null;
  created_at?: string | null;
  started_at?: string | null;
  ended_at?: string | null;
  duration_seconds?: number | null;
  error?: string | null;
  summary?: Record<string, unknown>;
  run_dir?: string | null;
  stages?: Array<Record<string, unknown>>;
  progress?: {
    stage?: string | null;
    stage_percent?: number;
    processed_drivers?: number | null;
    total_drivers?: number | null;
    overall_percent?: number;
    completed_stages?: number;
    total_stages?: number;
  };
  [key: string]: unknown;
}

export interface MonitorRunsResponse {
  items: MonitorRun[];
  total: number;
  summary?: {
    total: number;
    completed: number;
    failed: number;
    partial: number;
    running: number;
    stale?: number;
    incomplete: number;
  };
}

export interface MonitorRunDetailResponse {
  found: boolean;
  run?: MonitorRun | null;
  message?: string | null;
}

export interface MonitorLogFile {
  name: string;
  path: string;
  tail: string[];
}

export interface MonitorLogsResponse {
  run_id?: string | null;
  found: boolean;
  logs: MonitorLogFile[];
  message?: string | null;
}

export interface MonitorDriversResponse {
  run_id?: string | null;
  found: boolean;
  source_file?: string | null;
  rows: Record<string, unknown>[];
  total: number;
  message?: string | null;
}

export interface ComparisonRunRef {
  run_id?: string | null;
  status?: string | null;
  platform?: string | null;
  started_at?: string | null;
  ended_at?: string | null;
  run_dir?: string | null;
}

export interface ComparisonDomainResult {
  domain: string;
  base_file?: string | null;
  target_file?: string | null;
  base_available: boolean;
  target_available: boolean;
  base_reason?: string | null;
  target_reason?: string | null;
  incomplete: boolean;
  comparable: boolean;
  message?: string | null;
  added: Record<string, unknown>[];
  removed: Record<string, unknown>[];
  modified: Record<string, unknown>[];
  counts: Record<string, unknown>;
  notes?: string[];
}

export interface ComparisonResponse {
  found: boolean;
  status: string;
  comparable?: boolean | null;
  incomplete?: boolean | null;
  base_run?: ComparisonRunRef | null;
  target_run?: ComparisonRunRef | null;
  warnings?: string[];
  incomplete_reasons?: string[];
  domains?: Record<string, ComparisonDomainResult>;
  summary?: Record<string, unknown>;
  message?: string | null;
  error?: string | null;
  runs_available?: number | null;
  driver_filter?: string | null;
}

export interface ComparisonHistoryItem {
  base_run_id: string;
  target_run_id: string;
  status: string;
  comparable?: boolean | null;
  incomplete?: boolean | null;
  summary?: Record<string, unknown>;
  incomplete_reasons?: string[];
}

export interface ComparisonHistoryResponse {
  found: boolean;
  items: ComparisonHistoryItem[];
  total: number;
}

export interface AlertRecord {
  alert_id: string;
  category: string;
  severity: string;
  status: string;
  state: string;
  title: string;
  explanation: string;
  driver_name?: string | null;
  sha256?: string | null;
  cve_id?: string | null;
  evidence?: Record<string, unknown>[];
  source_file?: string | null;
  source_run_id?: string | null;
  base_run_id?: string | null;
  target_run_id?: string | null;
  inventory_scan_id?: string | null;
  device_id?: string | null;
  detected_at: string;
  last_detected_at: string;
  occurrence_count: number;
  review_status: string;
  acknowledged_at?: string | null;
  resolved_at?: string | null;
  history?: Record<string, unknown>[];
}

export interface AlertListResponse {
  items: AlertRecord[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AlertSummaryResponse {
  total: number;
  by_severity: Record<string, number>;
  by_status: Record<string, number>;
  by_category: Record<string, number>;
  critical_high_open: number;
  open_critical?: number;
  open_high?: number;
  requiring_analyst_review?: number;
  unread: number;
  recent: AlertRecord[];
  available?: boolean;
  source_file?: string | null;
  source_exists?: boolean;
  last_modified?: string | null;
  error?: string | null;
}

export interface AlertHistoryResponse {
  found: boolean;
  items: Record<string, unknown>[];
  total: number;
}
