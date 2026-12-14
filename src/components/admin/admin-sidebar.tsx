"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_NAV } from "@/config/navigation";
import { cn } from "@/lib/utils";
import { AnimatedLogo } from "./animated-logo";
import { useUiStore } from "@/stores/ui-store";

export function AdminSidebar() {
  const pathname = usePathname();
  const collapsed = useUiStore((s) => s.sidebarCollapsed);

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-30 flex flex-col border-r border-white/10 bg-[var(--admin-sidebar)] text-gray-200 transition-[width] duration-200",
        collapsed ? "hidden w-[68px] md:flex" : "w-44",
      )}
    >
      <div className="flex h-14 items-center gap-2 border-b border-white/10 px-3">
        <AnimatedLogo className="h-8 w-8 shrink-0 text-sky-400" />
        {!collapsed ? (
          <span className="text-sm font-semibold tracking-tight text-white">
            资产后台
          </span>
        ) : null}
      </div>
      <nav className="flex flex-1 flex-col gap-1 p-2 pt-3">
        {ADMIN_NAV.map((item) => {
          const active =
            item.path === "/"
              ? pathname === "/"
              : pathname.startsWith(item.path);
          const Icon = item.icon;
          return (
            <Link
              key={item.key}
              href={item.path}
              title={item.label}
              aria-current={active ? "page" : undefined}
              onClick={() => { if (window.innerWidth < 768) useUiStore.setState({ sidebarCollapsed: true }); }}
              className={cn(
                "flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] transition-colors",
                active
                  ? "bg-white/12 text-white"
                  : "text-gray-300 hover:bg-white/8 hover:text-white",
              )}
            >
              <Icon className="h-[18px] w-[18px] shrink-0 opacity-90" />
              {!collapsed ? <span>{item.label}</span> : null}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}