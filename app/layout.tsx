import type { Metadata } from "next";
import "./globals.css";
import { Sidebar } from "@/components/layout/sidebar";
import { DashboardSnapshotWatcher } from "@/components/dashboard/snapshot-watcher";

export const metadata: Metadata = {
  title: "BYOVD Research Platform",
  description: "Defensive BYOVD driver research and evidence dashboard",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Sidebar />
        <DashboardSnapshotWatcher />
        <div className="lg:pl-64 min-h-screen">
          <main className="p-4 sm:p-6 lg:p-8 max-w-[1800px] mx-auto">{children}</main>
        </div>
      </body>
    </html>
  );
}
