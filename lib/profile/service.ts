import "server-only";

import type { User } from "@supabase/supabase-js";
import type { Profile } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/prisma";

export class ProfileServiceError extends Error {
  constructor() {
    super("Your profile is temporarily unavailable. Please try again shortly.");
    this.name = "ProfileServiceError";
  }
}

function metadataFullName(user: User): string | null {
  const value = user.user_metadata?.full_name;
  if (typeof value !== "string") return null;

  const name = value.trim();
  return name.length > 0 && name.length <= 160 ? name : null;
}

export async function ensureProfile(user: User): Promise<Profile> {
  try {
    return await getPrismaClient().profile.upsert({
      where: { id: user.id },
      create: { id: user.id, fullName: metadataFullName(user) },
      // Never overwrite user-edited fields during an idempotent sync.
      update: {},
    });
  } catch (error) {
    console.error("FinTrack profile synchronization failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    throw new ProfileServiceError();
  }
}

export async function updateProfileName(
  userId: string,
  fullName: string,
): Promise<Profile> {
  try {
    return await getPrismaClient().profile.upsert({
      where: { id: userId },
      create: { id: userId, fullName },
      update: { fullName },
    });
  } catch (error) {
    console.error("FinTrack profile update failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    throw new ProfileServiceError();
  }
}
