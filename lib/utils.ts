import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(v?: string | null) {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleString();
}

export function shortHash(v?: string | null, n = 12) {
  if (!v) return "—";
  const s = v.trim();
  if (s.length <= n * 2) return s;
  return `${s.slice(0, n)}…${s.slice(-6)}`;
}

export function isMissingHash(v?: string | null) {
  const s = (v || "").trim().toLowerCase();
  return !s || ["missing_or_invalid_sha256", "n/a", "na", "none", "null", "unknown"].includes(s);
}
