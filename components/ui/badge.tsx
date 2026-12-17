import { cn } from "@/lib/utils";

const tones: Record<string, string> = {
  default: "bg-slate-700/50 text-slate-200 border-slate-600/50",
  blue: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  green: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  yellow: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  red: "bg-red-500/15 text-red-300 border-red-500/30",
  gray: "bg-slate-600/20 text-slate-300 border-slate-500/30",
};

export function Badge({ children, tone = "default", className }: { children: React.ReactNode; tone?: keyof typeof tones; className?: string }) {
  return <span className={cn("inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap", tones[tone] || tones.default, className)}>{children}</span>;
}

export function statusTone(v?: string | null): keyof typeof tones {
  const s = (v || "").toUpperCase();
  if (["RUNNING", "VALID", "YES", "SUCCESS"].some(x => s.includes(x))) return "green";
  if (["STOPPED", "NO_SHA256_MATCH_FOUND", "NO", "NONE"].some(x => s === x || s.includes(x))) return "gray";
  if (["CRITICAL", "MATCH", "UNSIGNED", "INVALID", "HIGH"].some(x => s.includes(x))) return "red";
  if (["MEDIUM", "WARNING", "REVIEW", "UNKNOWN", "MISSING", "INCOMPLETE", "REQUIRES"].some(x => s.includes(x))) return "yellow";
  if (["LOW", "INFO"].some(x => s.includes(x))) return "blue";
  return "default";
}
