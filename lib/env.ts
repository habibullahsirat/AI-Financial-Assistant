import "server-only";

export function getRequiredServerEnv(
  name: "DATABASE_URL" | "DIRECT_URL" | "APP_URL",
): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. Copy .env.example to .env.local and configure it.`,
    );
  }

  if (name === "APP_URL") {
    try {
      const url = new URL(value);
      if (
        (url.protocol !== "https:" && url.protocol !== "http:") ||
        url.username ||
        url.password ||
        (url.protocol === "http:" &&
          url.hostname !== "localhost" &&
          url.hostname !== "127.0.0.1")
      ) {
        throw new Error();
      }
      return url.origin;
    } catch {
      throw new Error(
        "Invalid APP_URL. Use your site's HTTPS origin (HTTP is allowed for localhost).",
      );
    }
  }

  try {
    const protocol = new URL(value).protocol;

    if (protocol !== "postgres:" && protocol !== "postgresql:") {
      throw new Error();
    }
  } catch {
    throw new Error(
      `Invalid ${name}. Use a PostgreSQL connection URL copied from your Supabase project.`,
    );
  }

  return value;
}

export function getAppUrl(): string {
  if (!process.env.APP_URL?.trim() && process.env.NODE_ENV !== "production") {
    return "http://localhost:3000";
  }

  return getRequiredServerEnv("APP_URL");
}
