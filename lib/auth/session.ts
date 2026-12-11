import "server-only";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { isAuthSessionMissingError, type User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function getCurrentUser(): Promise<User | null> {
  if (!isSupabaseConfigured()) return null;

  // Anonymous visitors have no session to verify. Read cookies before the
  // error handler so Next.js can propagate its dynamic-rendering signal.
  const cookieStore = await cookies();
  const hasSessionCookie = cookieStore
    .getAll()
    .some(({ name }) => /^sb-.+-auth-token(?:\.\d+)?$/.test(name));
  if (!hasSessionCookie) return null;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error) {
      // A visitor without a session is the normal anonymous state on /login
      // and /register. Supabase represents that state as a 400 Auth error.
      if (isAuthSessionMissingError(error)) return null;

      console.error("Supabase user verification failed", {
        status: error.status ?? "unknown",
        code: error.code ?? "unknown",
      });
      return null;
    }

    return data.user;
  } catch (error) {
    console.error("Supabase user verification failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return null;
  }
}

export async function requireUser(nextPath = "/dashboard"): Promise<User> {
  const user = await getCurrentUser();
  if (user) return user;

  const query = new URLSearchParams({ next: nextPath });
  if (!isSupabaseConfigured()) query.set("reason", "configuration");
  redirect(`/login?${query.toString()}`);
}

export async function redirectAuthenticatedUser(): Promise<void> {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");
}
