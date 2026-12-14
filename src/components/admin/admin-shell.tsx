"use client";

import { cn } from "@/lib/utils";
import { AdminHeader } from "./admin-header";
import { AdminSidebar } from "./admin-sidebar";
import { useUiStore } from "@/stores/ui-store";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const collapsed = useUiStore((s) => s.sidebarCollapsed);

  return (
    <div className="min-h-screen bg-[var(--admin-bg)] text-[var(--admin-text)]">
      <AdminSidebar />
      {!collapsed ? <button className="fixed inset-0 z-20 bg-black/30 md:hidden" aria-label="关闭侧栏" onClick={() => useUiStore.getState().toggleSidebar()} /> : null}
      <div
        className={cn(
          "flex min-h-screen flex-col transition-[padding] duration-200",
          collapsed ? "pl-0 md:pl-[68px]" : "pl-0 md:pl-44",
        )}
      >
        <AdminHeader />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}