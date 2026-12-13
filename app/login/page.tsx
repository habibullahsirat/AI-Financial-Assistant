import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirectAuthenticatedUser } from "@/lib/auth/session";
import { ActionForm } from "@/components/auth/action-form";
import { AuthShell } from "@/components/auth/auth-shell";
import { loginAction } from "@/app/actions/auth";

async function LoginContent({ searchParams }: { searchParams: Promise<{ next?: string; status?: string; error?: string }> }) {
  await connection();
  await redirectAuthenticatedUser();
  const query = await searchParams;
  const message = query.status === "signed-out" ? "You have been signed out." : query.status === "password-updated" ? "Password updated. Sign in with your new password." : query.error ? "That link could not be verified. Request a fresh email link." : undefined;
  return <AuthShell title="Welcome back" intro="Sign in to continue to your private FinTrack workspace." footer={<>New to FinTrack? <Link href="/register">Create an account</Link></>}>
    <ActionForm action={loginAction} fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email" }, { name: "password", label: "Password", type: "password", autoComplete: "current-password" }]} hidden={{ next: query.next ?? "/dashboard" }} button="Sign in" initialMessage={message} />
    <p className="form-below"><Link href="/forgot-password">Forgot your password?</Link></p>
  </AuthShell>;
}

export default function LoginPage(props: { searchParams: Promise<{ next?: string; status?: string; error?: string }> }) {
  return <Suspense fallback={<div className="loading-shell">Loading sign in…</div>}><LoginContent {...props} /></Suspense>;
}
