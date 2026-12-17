"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type EDRProviderStatus, type EDRSyncResponse } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { AlertRecord } from "@/lib/types";

function stateTone(state: string): "green" | "yellow" | "red" | "default" {
  if (state === "CONNECTED") return "green";
  if (state === "ERROR") return "red";
  if (state === "NOT_CONFIGURED" || state === "DISABLED") return "default";
  return "yellow";
}

export default function IntegrationsPage() {
  const [providers, setProviders] = useState<EDRProviderStatus[]>([]);
  const [result, setResult] = useState<EDRSyncResponse | null>(null);
  const [siemStatus, setSiemStatus] = useState<Awaited<ReturnType<typeof api.siemStatus>> | null>(null);
  const [siemAlerts, setSiemAlerts] = useState<AlertRecord[]>([]);
  const [deliveries, setDeliveries] = useState<Awaited<ReturnType<typeof api.siemDeliveries>>["items"]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState<string | null>(null);
  const [forwarding, setForwarding] = useState<string | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async (clearError = true) => {
    const errors: string[] = [];
    try {
      const [edrResult, siemResult, deliveryResult] = await Promise.allSettled([
        api.edrStatus(),
        api.siemStatus(),
        api.siemDeliveries(),
      ]);
      if (edrResult.status === "fulfilled") {
        setProviders(edrResult.value.providers);
      } else {
        setProviders([]);
        errors.push(edrResult.reason instanceof Error ? edrResult.reason.message : "Could not load EDR status.");
      }
      if (siemResult.status === "fulfilled") {
        setSiemStatus(siemResult.value);
        if (siemResult.value.enabled && siemResult.value.configured) {
          try {
            const alertResponse = await api.alerts({ page: 1, page_size: 10, status: "open" });
            setSiemAlerts(alertResponse.items);
          } catch (reason) {
            errors.push(reason instanceof Error ? reason.message : "Could not load local alerts.");
          }
        } else {
          setSiemAlerts([]);
        }
      } else {
        setSiemStatus(null);
        setSiemAlerts([]);
        errors.push(siemResult.reason instanceof Error ? siemResult.reason.message : "Could not load SIEM status.");
      }
      if (deliveryResult.status === "fulfilled") {
        setDeliveries(deliveryResult.value.items);
      } else {
        setDeliveries([]);
        errors.push(deliveryResult.reason instanceof Error ? deliveryResult.reason.message : "Could not load SIEM delivery history.");
      }
      if (errors.length > 0) setError(errors.join(" "));
      else if (clearError) setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load integration status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const syncProvider = async (provider: EDRProviderStatus["provider"]) => {
    setSyncing(provider);
    setError("");
    setResult(null);
    try {
      const response = await api.edrSync(provider);
      setResult(response);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Provider data retrieval failed.");
      await refresh(false);
    } finally {
      setSyncing(null);
    }
  };

  const forwardAlert = async (alertId: string) => {
    setForwarding(alertId);
    setError("");
    try {
      await api.siemForward(alertId);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "SIEM delivery failed.");
      await refresh(false);
    } finally {
      setForwarding(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="EDR & SIEM Integrations"
        description="Read-only endpoint security connections. A provider is connected only after a real API retrieval succeeds."
      />
      {error && <div role="alert" className="rounded-md border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</div>}
      {loading ? (
        <Card className="p-5"><p className="text-sm text-muted">Loading integration status…</p></Card>
      ) : (
        <section className="grid gap-4 xl:grid-cols-3">
          {providers.map((provider) => (
            <Card key={provider.provider} className="space-y-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-semibold">{provider.display_name}</h2>
                <Badge tone={stateTone(provider.state)}>{provider.state.replaceAll("_", " ")}</Badge>
              </div>
              <p className="min-h-10 text-sm text-muted">{provider.message}</p>
              {provider.last_synced_at && <p className="text-xs text-muted">Last successful retrieval: {new Date(provider.last_synced_at).toLocaleString()}</p>}
              <button
                type="button"
                onClick={() => void syncProvider(provider.provider)}
                disabled={!provider.enabled || !provider.configured || syncing !== null}
                className="rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-primary disabled:cursor-not-allowed disabled:opacity-40"
              >
                {syncing === provider.provider ? "Testing & retrieving…" : "Test connection & retrieve"}
              </button>
            </Card>
          ))}
        </section>
      )}

      {result && (
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold">Retrieved provider data</h2>
              <p className="mt-1 text-xs text-muted">{result.provider} · {result.message} · {new Date(result.synced_at).toLocaleString()}</p>
            </div>
            <Badge tone="green">{result.state}</Badge>
          </div>
          {result.truncated && <p className="text-xs text-amber-200">Results are capped at 50 records per category. The provider may have more records.</p>}
          <p className="text-sm text-muted">{result.devices_retrieved} devices · {result.alerts_retrieved} alerts</p>
          <div className="grid gap-5 lg:grid-cols-2">
            <RecordList title="Devices" records={result.devices} />
            <RecordList title="Alerts / threats" records={result.alerts} />
          </div>
        </Card>
      )}

      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">SIEM forwarding</h2>
        {siemStatus ? (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Badge tone={stateTone(siemStatus.state)}>{siemStatus.state.replaceAll("_", " ")}</Badge>
              {siemStatus.provider && <span className="text-sm text-muted">Provider: {siemStatus.provider}</span>}
              <span className="text-sm text-muted">{siemStatus.message}</span>
            </div>
            {siemStatus.enabled && siemStatus.configured && (
              <>
                <p className="text-xs text-muted">Only explicitly selected alerts are sent. The forwarded record contains minimized alert evidence, not raw endpoint inventory. A successful delivery is the connection test; no synthetic test event is sent.</p>
                <div className="space-y-2">
                  {siemAlerts.length === 0 ? (
                    <p className="text-sm text-muted">No open alerts are available to forward.</p>
                  ) : siemAlerts.map((alert) => {
                    const delivery = deliveries.find((item) => item.alert_id === alert.alert_id && item.provider === siemStatus.provider);
                    return (
                      <div key={alert.alert_id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-bg2 p-3">
                        <div>
                          <p className="text-sm font-medium">{alert.title}</p>
                          <p className="text-xs text-muted">{alert.severity} · {alert.driver_name || "Driver unspecified"}{alert.cve_id ? ` · ${alert.cve_id}` : ""}</p>
                          {delivery && <p className="mt-1 text-xs text-muted">Delivery: {delivery.status} ({delivery.attempts} attempt{delivery.attempts === 1 ? "" : "s"})</p>}
                        </div>
                        <button
                          type="button"
                          onClick={() => void forwardAlert(alert.alert_id)}
                          disabled={forwarding !== null || delivery?.status === "DELIVERED"}
                          className="rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-primary disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {forwarding === alert.alert_id ? "Sending…" : delivery?.status === "FAILED" ? "Retry delivery" : delivery?.status === "DELIVERED" ? "Already delivered" : "Forward alert"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </>
        ) : <p className="text-sm text-muted">SIEM status is unavailable.</p>}
        {deliveries.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-medium">Recent delivery attempts</h3>
            <ul className="space-y-1 text-xs text-muted">
              {deliveries.slice(0, 5).map((delivery) => (
                <li key={delivery.delivery_id} className="flex flex-wrap items-center justify-between gap-2">
                  <span>{delivery.updated_at} · {delivery.provider} · {delivery.status} · {delivery.message}</span>
                  {delivery.status === "FAILED" && (
                    <button
                      type="button"
                      onClick={() => void forwardAlert(delivery.alert_id)}
                      disabled={forwarding !== null}
                      className="rounded border border-primary/30 px-2 py-1 text-primary disabled:opacity-40"
                    >
                      Retry
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}

function RecordList({ title, records }: { title: string; records: Record<string, unknown>[] }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-medium">{title}</h3>
      {records.length === 0 ? (
        <p className="rounded-md border border-border p-3 text-sm text-muted">No records were returned.</p>
      ) : (
        <ul className="max-h-80 space-y-2 overflow-auto">
          {records.map((record, index) => (
            <li key={stringValue(record.id) || `${title}-${index}`} className="rounded-md border border-border bg-bg2 p-3">
              <p className="text-sm font-medium">{stringValue(record.name) || stringValue(record.title) || stringValue(record.id) || "Unnamed record"}</p>
              {stringValue(record.id) && <p className="mt-1 text-xs text-muted">ID: {stringValue(record.id)}</p>}
              <p className="mt-1 text-xs text-muted">
                {[record.platform, record.severity, record.status || record.health, record.created_at || record.last_seen]
                  .map(stringValue).filter(Boolean).join(" · ") || "No additional details returned"}
              </p>
              {stringValue(record.device_id) && <p className="mt-1 text-xs text-muted">Endpoint ID: {stringValue(record.device_id)}</p>}
              {stringValue(record.description) && <p className="mt-2 text-xs text-muted">{stringValue(record.description)}</p>}
              {isRecord(record.correlation) && (
                <div className="mt-2 rounded border border-border/70 p-2">
                  <p className="text-xs font-medium text-text">Correlation: {stringValue(record.correlation.status)}</p>
                  <p className="mt-1 text-xs text-muted">{stringValue(record.correlation.message)}</p>
                  {isRecord(record.correlation.driver) && (
                    <p className="mt-1 text-xs text-muted">
                      Local driver: {stringValue(record.correlation.driver.Name) || "unknown"}
                      {stringValue(record.correlation.driver.SHA256) ? ` · SHA256 ${stringValue(record.correlation.driver.SHA256)}` : ""}
                    </p>
                  )}
                  {typeof record.correlation.blocklist_match === "boolean" && (
                    <p className="mt-1 text-xs text-muted">Exact-hash blocklist evidence: {record.correlation.blocklist_match ? "matched" : "not matched"}</p>
                  )}
                  {Array.isArray(record.correlation.cve_evidence) && record.correlation.cve_evidence.length > 0 && (
                    <p className="mt-1 text-xs text-muted">{record.correlation.cve_evidence.length} local CVE evidence record(s); analyst review required.</p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
