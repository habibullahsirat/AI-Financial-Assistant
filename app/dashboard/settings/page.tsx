import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ActionForm } from "@/components/auth/action-form";
import { requireFinanceUser } from "@/lib/finance/context";
import { ensureProfile } from "@/lib/profile/service";
import { updateProfileAction } from "@/app/actions/auth";

async function SettingsContent() {
  await connection();
  const user = await requireFinanceUser();
  const profile = await ensureProfile(user);
  return <div className="page-content settings-page"><p className="eyebrow"><span className="eyebrow-dot"/>ACCOUNT</p><h1>Settings</h1><p className="dashboard-intro">Manage your FinTrack profile, account security, and personal data.</p>
    <section className="settings-card settings-section"><div><span className="summary-label">PROFILE</span><h2>Personal details</h2><p>Your sign-in email is managed by Supabase Auth and is read-only here.</p></div><label className="field"><span>Email address</span><input value={user.email ?? ""} readOnly aria-readonly="true"/></label><ActionForm action={updateProfileAction} fields={[{ name: "fullName", label: "Display name", autoComplete: "name", defaultValue: profile.fullName ?? "" }]} button="Save profile"/></section>
    <section className="settings-card settings-section"><div><span className="summary-label">SECURITY</span><h2>Password and sign-in</h2><p>Change your password using Supabase Auth. Passwords are never stored by FinTrack.</p></div><Link className="button button-small" href="/dashboard/security">Manage password →</Link></section>
    <section className="settings-card settings-section"><div><span className="summary-label">DATA AND PRIVACY</span><h2>Your financial data</h2><p>Download a versioned JSON archive or individual CSV datasets, including transaction and savings-goal history.</p></div><Link className="button button-small" href="/dashboard/settings/data">Export personal data →</Link></section>
    <section className="settings-card settings-section"><div><span className="summary-label">FINANCIAL PREFERENCES</span><h2>BDT · Asia/Dhaka</h2><p>This account uses BDT amounts and Dhaka calendar dates. Currency conversion and per-user display preferences are not supported; changing a symbol would not convert stored amounts.</p></div></section>
  </div>;
}
export default function SettingsPage(){return <Suspense fallback={<div className="loading-shell">Loading settings…</div>}><SettingsContent/></Suspense>;}
