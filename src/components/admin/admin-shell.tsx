"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_NAV } from "@/config/navigation";
import { cn } from "@/lib/utils";
import { AdminHeader } from "./admin-header";
import { AdminSidebar } from "./admin-sidebar";
import { useUiStore } from "@/stores/ui-store";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const collapsed = useUiStore((s) => s.sidebarCollapsed);

  return (
    <div className="min-h-screen bg-[var(--admin-bg)] text-[var(--admin-text)]">
      <AdminSidebar />
      <nav
        aria-label="移动导航"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        {ADMIN_NAV.map(({ key, path: href, label, icon: Icon }) => (
          <Link
            key={key}
            href={href}
            aria-label={label}
            aria-current={path === href ? "page" : undefined}
            className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs text-slate-500 aria-[current=page]:font-semibold aria-[current=page]:text-blue-700"
          >
            <Icon size={21} strokeWidth={path === href ? 2.5 : 1.8} />
            {{
              market: "大盘",
              stats: "收益",
              analysis: "分析",
              assistant: "AI 助手",
              settings: "设置",
            }[key] ?? label}
          </Link>
        ))}
      </nav>
      <div
        className={cn(
          "flex min-h-screen flex-col transition-[padding] duration-200",
          collapsed ? "pl-0 md:pl-[68px]" : "pl-0 md:pl-44",
        )}
      >
        <AdminHeader />
        <main className="mx-auto w-full max-w-7xl min-w-0 flex-1 px-3 py-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:px-6 md:py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
