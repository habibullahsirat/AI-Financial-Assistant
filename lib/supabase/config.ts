export type SupabasePublicConfig = {
  url: string;
  publishableKey: string;
};

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim(),
  );
}

export function getSupabasePublicConfig(): SupabasePublicConfig {
  const urlValue = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const missing = [
    !urlValue && "NEXT_PUBLIC_SUPABASE_URL",
    !publishableKey && "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  ].filter(Boolean);

  if (missing.length > 0) {
    throw new Error(`Missing Supabase configuration: ${missing.join(", ")}.`);
  }

  let url: URL;
  try {
    url = new URL(urlValue!);
  } catch {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be a valid HTTPS URL.");
  }

  const isLocalHttp =
    url.protocol === "http:" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1");

  if (url.protocol !== "https:" && !isLocalHttp) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL must use HTTPS outside localhost.",
    );
  }

  const key = publishableKey!;
  const isPublishable = key.startsWith("sb_publishable_");
  let isLegacyAnon = false;
  if (key.split(".").length === 3) {
    try {
      const payload = JSON.parse(
        atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
      ) as { role?: unknown };
      isLegacyAnon = payload.role === "anon";
      if (
        payload.role === "service_role" ||
        payload.role === "supabase_admin"
      ) {
        throw new Error("privileged");
      }
    } catch (error) {
      if (error instanceof Error && error.message === "privileged") {
        throw new Error(
          "Use a Supabase publishable or anon key here; privileged keys must stay server-side.",
        );
      }
    }
  }

  if (!isPublishable && !isLegacyAnon) {
    throw new Error(
      "Use a Supabase publishable key or legacy anon key; secret keys must stay server-side.",
    );
  }

  return { url: url.origin, publishableKey: key };
}
