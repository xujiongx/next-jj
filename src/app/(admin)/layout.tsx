import { currentUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { AppProviders } from "@/components/providers/app-providers";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await currentUser())) redirect("/login");
  return (
    <AppProviders>
      <AdminShell>{children}</AdminShell>
    </AppProviders>
  );
}