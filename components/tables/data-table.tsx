"use client";
import { ChevronLeft, ChevronRight, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => React.ReactNode;
  className?: string;
  sortable?: boolean;
}

export function DataTable<T extends Record<string, any>>({
  columns, data, page, totalPages, total, onPageChange, sortBy, sortDir, onSort,
}: {
  columns: Column<T>[];
  data: T[];
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (p: number) => void;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  onSort?: (key: string) => void;
}) {
  return (
    <div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="min-w-full text-sm">
          <thead className="bg-[#101a2b] text-muted">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={cn("px-3 py-3 text-left font-medium whitespace-nowrap", c.className)}>
                  {c.sortable && onSort ? (
                    <button className="inline-flex items-center gap-1 hover:text-text" onClick={() => onSort(c.key)}>
                      {c.header}
                      <ChevronsUpDown className={cn("h-3.5 w-3.5", sortBy === c.key && "text-primary")} />
                    </button>
                  ) : c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {data.length === 0 ? (
              <tr><td colSpan={columns.length} className="px-3 py-10 text-center text-muted">No records found.</td></tr>
            ) : data.map((row, i) => (
              <tr key={i} className="hover:bg-white/[0.02]">
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-3 py-2.5 align-top text-slate-200 whitespace-nowrap", c.className)}>
                    {c.render ? c.render(row) : (row[c.key] ?? "—") || "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-3 text-xs text-muted">
        <div>{total.toLocaleString()} record(s) • page {page} of {totalPages}</div>
        <div className="flex items-center gap-2">
          <button disabled={page <= 1} onClick={() => onPageChange(page - 1)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-border hover:bg-white/5 disabled:opacity-40"><ChevronLeft className="h-3.5 w-3.5" />Prev</button>
          <button disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-border hover:bg-white/5 disabled:opacity-40">Next<ChevronRight className="h-3.5 w-3.5" /></button>
        </div>
      </div>
    </div>
  );
}
