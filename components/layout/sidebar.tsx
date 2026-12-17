"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, HardDrive, ShieldAlert, Bug, FileSearch, Gauge, FileText, Activity, Menu, X, Bot, Radar, Bell, Network } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const nav = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/drivers", label: "Driver Inventory", icon: HardDrive },
  { href: "/blocklist", label: "MS Blocklist", icon: ShieldAlert },
  { href: "/cve-analysis", label: "NVD / CVE Analysis", icon: Bug },
  { href: "/driver-evidence", label: "Driver Evidence", icon: FileSearch },
  { href: "/risk-assessment", label: "Risk Assessment", icon: Gauge },
  { href: "/monitoring", label: "Monitoring", icon: Radar },
  { href: "/alerts", label: "Alerts & Notifications", icon: Bell },
  { href: "/ai-assistant", label: "AI Assistant", icon: Bot },
  { href: "/integrations", label: "EDR & SIEM", icon: Network },
  { href: "/reports", label: "Reports & Exports", icon: FileText },
];

function AlertNavBadge() {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const summary = await api.alertSummary();
        if (!cancelled) setUnread(Number(summary.unread || 0));
      } catch {
        /* backend unavailable; leave badge hidden */
      }
    };
    void load();
    const id = window.setInterval(load, 30000);
    return () => { cancelled = true; window.clearInterval(id); };
  }, []);
  if (unread <= 0) return null;
  return (
    <span className="ml-auto rounded-full bg-red-500/20 border border-red-500/40 px-2 py-0.5 text-[10px] font-semibold text-red-100" aria-label={`${unread} unread alerts`}>
      {unread > 99 ? "99+" : unread}
    </span>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1 px-3 py-4">
      {nav.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link key={item.href} href={item.href} onClick={onNavigate}
            className={cn("flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors",
              active ? "bg-primary/10 text-primary border border-primary/20" : "text-muted hover:text-text hover:bg-white/5 border border-transparent")}>
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
            {item.href === "/alerts" && <AlertNavBadge />}
          </Link>
        );
      })}
    </nav>
  );
}

export function Sidebar() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-border bg-[#0A101C]">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-border">
          <div className="h-9 w-9 rounded-md bg-primary/15 border border-primary/30 flex items-center justify-center">
            <Activity className="h-5 w-5 text-primary" />
          </div>
          <div>
            <div className="text-sm font-semibold text-text leading-tight">BYOVD Research</div>
            <div className="text-[11px] text-muted">Defensive SOC Dashboard</div>
          </div>
        </div>
        <NavLinks />
        <div className="mt-auto px-5 py-4 border-t border-border text-[11px] text-muted">
          <div>Read-only analysis platform</div>
          <div className="mt-1 text-slate-500">No driver execution / no remediation</div>
        </div>
      </aside>

      <div className="lg:hidden sticky top-0 z-40 flex items-center justify-between border-b border-border bg-[#0A101C]/95 backdrop-blur px-4 py-3">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-primary" />
          <span className="text-sm font-semibold">BYOVD Research</span>
        </div>
        <button onClick={() => setOpen(true)} className="p-2 rounded hover:bg-white/5" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
      </div>
      {open && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-0 bottom-0 w-72 bg-[#0A101C] border-r border-border">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <span className="text-sm font-semibold">Navigation</span>
              <button onClick={() => setOpen(false)} className="p-2 rounded hover:bg-white/5"><X className="h-4 w-4" /></button>
            </div>
            <NavLinks onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
