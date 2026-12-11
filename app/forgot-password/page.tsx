import Link from "next/link";
import { Suspense } from "react";
import { redirectAuthenticatedUser } from "@/lib/auth/session";
import { ActionForm } from "@/components/auth/action-form";
import { AuthShell } from "@/components/auth/auth-shell";
import { requestPasswordResetAction } from "@/app/actions/auth";

async function ForgotPasswordContent({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await redirectAuthenticatedUser();
  const query = await searchParams;
  return <AuthShell title="Reset your password" intro="Enter your account email. If it matches an account, we’ll send a secure reset link." footer={<Link href="/login">Back to sign in</Link>}>
    <ActionForm action={requestPasswordResetAction} fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email" }]} button="Send reset link" initialMessage={query.error === "invalid-link" ? "That reset link could not be verified or has expired. Request a new one." : undefined} />
  </AuthShell>;
}

export default function ForgotPasswordPage(props: { searchParams: Promise<{ error?: string }> }) {
  return <Suspense fallback={<div className="loading-shell">Loading password recovery…</div>}><ForgotPasswordContent {...props} /></Suspense>;
}
