"use client";
import { api } from "@/lib/http/client";
import { localCacheClearNamespace } from "@/lib/cache/local-cache";


import { usePathname } from "next/navigation";
import { ADMIN_NAV } from "@/config/navigation";
import { Button } from "@/components/ui/button";
import { LogOut, PanelLeft } from "lucide-react";
import { useUiStore } from "@/stores/ui-store";

export function AdminHeader() {
  const pathname = usePathname();
  const title =
    ADMIN_NAV.find((n) =>
      n.path === "/" ? pathname === "/" : pathname.startsWith(n.path),
    )?.label ?? "资产管理系统";
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  return (
    <header className="sticky top-0 z-20 flex h-12 md:h-14 items-center gap-3 border-b border-[var(--admin-line)] bg-white/85 px-4 backdrop-blur-xl supports-[backdrop-filter]:bg-white/70">
      <Button
        variant="ghost"
        size="icon-sm" className="hidden md:inline-flex"
        aria-expanded={!collapsed}
        onClick={toggleSidebar}
        aria-label="切换侧栏"
      >
        <PanelLeft className="h-4 w-4" />
      </Button>
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-[var(--admin-muted)]">
          资产管理系统
        </span>
        <span className="hidden text-[var(--admin-line)] md:inline">/</span>
        <span className="hidden md:inline text-sm font-semibold text-[var(--admin-text)]">
          {title}
        </span>
      </div>
      <Button aria-label="退出登录" variant="ghost" size="sm" className="ml-auto shrink-0" onClick={async () => {
        try { await api.post("/api/auth/logout"); await localCacheClearNamespace(); window.location.replace("/login"); }
        catch { window.alert("退出失败，请重试"); }
      }}><LogOut size={16} /><span className="hidden sm:inline">退出登录</span></Button>
    </header>
  );
}