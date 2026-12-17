import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

export function StatCard({ title, value, subtitle, icon: Icon, tone = "blue" }: { title: string; value: string | number; subtitle?: string; icon: LucideIcon; tone?: "blue" | "green" | "yellow" | "red" | "gray" }) {
  const tones = {
    blue: "text-sky-400 bg-sky-500/10 border-sky-500/20",
    green: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
    yellow: "text-amber-400 bg-amber-500/10 border-amber-500/20",
    red: "text-red-400 bg-red-500/10 border-red-500/20",
    gray: "text-slate-300 bg-slate-500/10 border-slate-500/20",
  };
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted uppercase tracking-wide">{title}</p>
            <p className="mt-2 text-2xl font-semibold text-text">{value}</p>
            {subtitle && <p className="mt-1 text-[11px] text-muted leading-snug">{subtitle}</p>}
          </div>
          <div className={cn("h-9 w-9 rounded-md border flex items-center justify-center shrink-0", tones[tone])}>
            <Icon className="h-4 w-4" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
