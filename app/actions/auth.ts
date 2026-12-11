"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getAppUrl } from "@/lib/env";
import { getCurrentUser } from "@/lib/auth/session";
import { safeAppPath } from "@/lib/auth/redirects";
import { createClient } from "@/lib/supabase/server";
import { ensureProfile, updateProfileName } from "@/lib/profile/service";
import {
  isValidEmail,
  readText,
  validatePassword,
} from "@/lib/validation/auth";
import { validateDisplayName } from "@/lib/validation/profile.mjs";

export type ActionState = { message: string; success?: boolean };
const failure = (message: string): ActionState => ({ message });

export async function registerAction(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const name = readText(form, "fullName");
  const email = readText(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const confirmation = String(form.get("confirmation") ?? "");
  if (!name || name.length > 160)
    return failure("Enter a name up to 160 characters.");
  if (!isValidEmail(email)) return failure("Enter a valid email address.");
  const passwordIssue = validatePassword(password);
  if (passwordIssue) return failure(passwordIssue);
  if (password !== confirmation) return failure("The passwords do not match.");
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name },
        emailRedirectTo: `${getAppUrl()}/auth/callback?next=/dashboard`,
      },
    });
    if (error)
      return failure(
        "We could not create your account. Check your details and try again.",
      );
    if (data.user && data.session) {
      await ensureProfile(data.user);
      redirect("/dashboard");
    }
    return {
      message:
        "If registration succeeded, check your inbox for a confirmation link.",
    };
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Registration failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return failure(
      "We could not complete registration right now. Please try again.",
    );
  }
}

export async function loginAction(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const email = readText(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const next = safeAppPath(readText(form, "next"));
  if (!isValidEmail(email) || !password || password.length > 1024)
    return failure("Email or password is incorrect.");
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error?.code === "email_not_confirmed")
      return failure(
        "Confirm your email using the link we sent before signing in.",
      );
    if (error || !data.user) return failure("Email or password is incorrect.");
    await ensureProfile(data.user);
  } catch (error) {
    console.error("Login failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return failure("We could not sign you in right now. Please try again.");
  }
  redirect(next);
}

export async function requestPasswordResetAction(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const email = readText(form, "email").toLowerCase();
  if (!isValidEmail(email)) return failure("Enter a valid email address.");
  try {
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${getAppUrl()}/auth/callback?next=/reset-password&flow=recovery`,
    });
  } catch (error) {
    console.error("Password recovery request failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
  }
  return {
    message:
      "If an account matches that email, password reset instructions will be sent.",
  };
}

export async function logoutAction(): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error("Sign out failed", { status: error.status ?? "unknown" });
    redirect("/dashboard?error=signout");
  }
  redirect("/login?status=signed-out");
}

export async function updateProfileAction(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/dashboard/profile");
  const parsed = validateDisplayName(readText(form, "fullName"));
  if (!parsed.ok) return failure(parsed.message);
  try {
    await updateProfileName(user.id, parsed.value);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/profile");
    return { message: "Profile saved.", success: true };
  } catch {
    return failure("Your profile could not be saved. Please try again.");
  }
}

export async function changePasswordAction(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/dashboard/security");
  const currentPassword = String(form.get("currentPassword") ?? "");
  const password = String(form.get("password") ?? "");
  const confirmation = String(form.get("confirmation") ?? "");
  const issue = validatePassword(password);
  if (!currentPassword) return failure("Enter your current password.");
  if (issue) return failure(issue);
  if (password !== confirmation)
    return failure("The new passwords do not match.");
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({
      password,
      current_password: currentPassword,
    });
    if (error)
      return failure(
        "Password change failed. Check your current password and try again.",
      );
    return { message: "Password changed.", success: true };
  } catch (error) {
    console.error("Password change failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return failure("Password change failed. Please try again.");
  }
}

export async function resetPasswordAction(
  _state: ActionState,
  form: FormData,
): Promise<ActionState> {
  const cookieStore = await cookies();
  if (cookieStore.get("fintrack-password-recovery")?.value !== "1") {
    return failure(
      "Open a valid password reset link before choosing a new password.",
    );
  }
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/reset-password");
  const password = String(form.get("password") ?? "");
  const confirmation = String(form.get("confirmation") ?? "");
  const issue = validatePassword(password);
  if (issue) return failure(issue);
  if (password !== confirmation) return failure("The passwords do not match.");
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error)
      return failure(
        "This reset link may have expired. Request a new one and try again.",
      );
    cookieStore.delete("fintrack-password-recovery");
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Password reset failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return failure("Password reset failed. Request a new link and try again.");
  }
  redirect("/dashboard/security?status=password-updated");
}
