import "server-only";

import type { User } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth/session";
import { ensureProfile } from "@/lib/profile/service";

export async function requireFinanceUser(): Promise<User> {
  const user = await requireUser("/dashboard");
  // Phase 2 synchronization is idempotent and guarantees the existing Profile
  // row required by the financial foreign keys.
  await ensureProfile(user);
  return user;
}
