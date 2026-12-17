import type { DataSourceStatus, SourceHealthState } from "@/lib/types";

export interface SourceHealthPresentation {
  label: string;
  tone: "green" | "gray" | "red" | "yellow";
  message: string;
}

export function sourceHealthPresentation(source: DataSourceStatus): SourceHealthPresentation {
  const state: SourceHealthState = source.health_state || (
    !source.available
      ? source.error && !/file not found|missing/i.test(source.error)
        ? "UNREADABLE"
        : "MISSING"
      : source.stale
        ? "STALE"
        : source.row_count === 0
          ? "AVAILABLE_EMPTY"
          : "AVAILABLE_WITH_RECORDS"
  );
  const message = source.status_message;

  switch (state) {
    case "AVAILABLE_WITH_RECORDS":
      return { label: "Available with records", tone: "green", message: message || `Available · ${source.row_count} records` };
    case "AVAILABLE_EMPTY":
      return {
        label: "Available · 0 records",
        tone: "gray",
        message: [message || "Available · 0 records", source.stale ? "Source data may be stale." : ""].filter(Boolean).join(" "),
      };
    case "MISSING":
      return { label: "Source file missing", tone: "red", message: message || "Source file missing." };
    case "UNREADABLE":
      return { label: "Unable to read source", tone: "red", message: message || "Unable to read source." };
    case "INVALID_FORMAT":
      return { label: "Invalid source format", tone: "red", message: message || "Invalid source format." };
    case "STALE":
      return { label: "Source data may be stale", tone: "yellow", message: message || "Source data may be stale." };
    case "INCOMPLETE":
      return { label: "Previous scan incomplete", tone: "yellow", message: message || "Previous scan incomplete." };
  }
}
