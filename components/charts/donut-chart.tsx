"use client";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";
import type { ChartPoint } from "@/lib/types";

const COLORS = ["#38BDF8", "#22C55E", "#F59E0B", "#EF4444", "#A78BFA", "#94A3B8", "#FB7185", "#2DD4BF", "#F97316"];

export function DonutChart({ data }: { data: ChartPoint[]; name?: string }) {
  if (!data || data.length === 0) return <div className="h-56 flex items-center justify-center text-sm text-muted">No data available</div>;
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
            {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
          </Pie>
          <Tooltip contentStyle={{ background: "#111827", border: "1px solid #24324A", borderRadius: 8, color: "#F8FAFC" }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
