import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { AuthShell } from "@/components/auth/auth-shell";
import { ActionForm } from "@/components/auth/action-form";
import { resetPasswordAction } from "@/app/actions/auth";
import { getCurrentUser } from "@/lib/auth/session";

async function ResetPasswordContent() {
  const [user, cookieStore] = await Promise.all([getCurrentUser(), cookies()]);
  if (!user || cookieStore.get("fintrack-password-recovery")?.value !== "1") {
    return <AuthShell title="Reset link needed" intro="Open the password reset link from your email, or request a new one." footer={<Link href="/forgot-password">Request a reset link</Link>}><p className="form-message">For your security, a signed-in session by itself cannot reset a password here.</p></AuthShell>;
  }
  return <AuthShell title="Choose a new password" intro="Use at least 12 characters. This will replace your current password." footer={<Link href="/login">Return to sign in</Link>}>
    <ActionForm action={resetPasswordAction} fields={[{ name: "password", label: "New password", type: "password", autoComplete: "new-password" }, { name: "confirmation", label: "Confirm new password", type: "password", autoComplete: "new-password" }]} button="Update password" />
  </AuthShell>;
}

export default function ResetPasswordPage() {
  return <Suspense fallback={<div className="loading-shell">Verifying reset link…</div>}><ResetPasswordContent /></Suspense>;
}
