"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const SNAPSHOT_CHANGED_EVENT = "byovd-dashboard-snapshot-changed";

export function useDashboardSnapshotRefresh(refresh: () => void | Promise<void>) {
  useEffect(() => {
    const handleSnapshotChange = () => {
      void refresh();
    };
    window.addEventListener(SNAPSHOT_CHANGED_EVENT, handleSnapshotChange);
    return () => window.removeEventListener(SNAPSHOT_CHANGED_EVENT, handleSnapshotChange);
  }, [refresh]);
}

export function DashboardSnapshotWatcher() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let initialized = false;
    let snapshotToken = "";

    const checkSnapshot = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const status = await api.dashboardSnapshot();
        if (!active) return;
        const nextToken = [
          status.dashboard_run?.run_id || "",
          status.latest_run?.run_id || "",
          status.latest_run?.status || "",
          status.latest_run?.scan_time || "",
          status.inventory_scan_status || "",
          status.latest_inventory_scan?.run_id || "",
          status.latest_inventory_scan?.status || "",
          status.latest_inventory_scan?.scan_time || "",
          status.latest_inventory_attempt?.run_id || "",
          status.latest_inventory_attempt?.status || "",
          status.latest_inventory_attempt?.scan_time || "",
        ].join("|");
        if (initialized && nextToken !== snapshotToken) {
          window.dispatchEvent(new Event(SNAPSHOT_CHANGED_EVENT));
        }
        snapshotToken = nextToken;
        initialized = true;
        setError(null);
      } catch (reason) {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Unable to check for updated monitoring data.");
        }
      } finally {
        inFlight = false;
      }
    };

    void checkSnapshot();
    const timer = window.setInterval(() => void checkSnapshot(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  if (!error) return null;
  return (
    <div role="alert" className="fixed bottom-4 right-4 z-50 max-w-md rounded-md border border-red-500/30 bg-[#0A101C] px-4 py-3 text-xs text-red-200 shadow-lg">
      Dashboard refresh status unavailable: {error}
    </div>
  );
}
