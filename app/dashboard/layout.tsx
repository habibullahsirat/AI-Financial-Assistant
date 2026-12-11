import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { LogoutButton } from "@/components/dashboard/logout-button";
import { DashboardNavigation } from "@/components/dashboard/dashboard-navigation";

async function ProtectedDashboard({ children }: { children: React.ReactNode }) {
  // Supabase validates session expiry using the current time. Keep this auth
  // and profile subtree out of the static shell and render it per request.
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/dashboard");
  return <div className="dashboard-layout">
    <aside className="dashboard-sidebar"><Link className="brand" href="/dashboard"><span className="brand-mark"><span /><span /><span /></span>FinTrack</Link>
      <p className="sidebar-label">WORKSPACE</p><DashboardNavigation />
      <div className="sidebar-bottom"><span>{user.email ?? "Signed-in account"}</span><LogoutButton /></div>
    </aside>
    <section className="dashboard-main"><header className="dashboard-top"><span>PERSONAL FINANCE</span><span>YOUR FINANCIAL SPACE</span></header><main>{children}</main></section>
  </div>;
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<div className="loading-shell">Loading your workspace…</div>}><ProtectedDashboard>{children}</ProtectedDashboard></Suspense>;
}
