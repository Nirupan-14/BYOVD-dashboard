"use client";
import { BarChart as RB, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import type { ChartPoint } from "@/lib/types";

export function SimpleBarChart({ data, color = "#38BDF8" }: { data: ChartPoint[]; color?: string }) {
  if (!data || data.length === 0) return <div className="h-56 flex items-center justify-center text-sm text-muted">No data available</div>;
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <RB data={data} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2b40" />
          <XAxis dataKey="name" tick={{ fill: "#94A3B8", fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={55} />
          <YAxis tick={{ fill: "#94A3B8", fontSize: 11 }} allowDecimals={false} />
          <Tooltip contentStyle={{ background: "#111827", border: "1px solid #24324A", borderRadius: 8, color: "#F8FAFC" }} />
          <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} />
        </RB>
      </ResponsiveContainer>
    </div>
  );
}
