import { ActionForm } from "@/components/auth/action-form";
import { changePasswordAction } from "@/app/actions/auth";

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const query = await searchParams;
  return <div className="page-content"><p className="eyebrow"><span className="eyebrow-dot" />ACCOUNT</p><h1>Security</h1><p className="dashboard-intro">Change the password for your FinTrack account.</p>
    {query.status === "password-updated" && <p className="form-message success" role="status">Password changed successfully.</p>}
    <section className="settings-card"><ActionForm action={changePasswordAction} fields={[{ name: "currentPassword", label: "Current password", type: "password", autoComplete: "current-password" }, { name: "password", label: "New password (12–72 characters)", type: "password", autoComplete: "new-password" }, { name: "confirmation", label: "Confirm new password", type: "password", autoComplete: "new-password" }]} button="Change password" /></section>
  </div>;
}
