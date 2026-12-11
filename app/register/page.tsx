import Link from "next/link";
import { Suspense } from "react";
import { redirectAuthenticatedUser } from "@/lib/auth/session";
import { ActionForm } from "@/components/auth/action-form";
import { AuthShell } from "@/components/auth/auth-shell";
import { registerAction } from "@/app/actions/auth";

async function RegisterContent() {
  await redirectAuthenticatedUser();
  return <AuthShell title="Create your account" intro="Start with a private account. Your financial workspace is ready for future phases." footer={<>Already registered? <Link href="/login">Sign in</Link></>}>
    <ActionForm action={registerAction} fields={[{ name: "fullName", label: "Full name", autoComplete: "name" }, { name: "email", label: "Email", type: "email", autoComplete: "email" }, { name: "password", label: "Password (12–72 characters)", type: "password", autoComplete: "new-password" }, { name: "confirmation", label: "Confirm password", type: "password", autoComplete: "new-password" }]} button="Create account" />
  </AuthShell>;
}

export default function RegisterPage() {
  return <Suspense fallback={<div className="loading-shell">Loading account setup…</div>}><RegisterContent /></Suspense>;
}
