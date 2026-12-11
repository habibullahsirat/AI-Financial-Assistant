import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  getSupabasePublicConfig,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { buildContentSecurityPolicy } from "@/lib/security/csp.mjs";

export async function updateSession(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const csp = buildContentSecurityPolicy({
    nonce,
    development: dev,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim(),
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const createResponse = () => {
    const result = NextResponse.next({ request: { headers: requestHeaders } });
    result.headers.set("Content-Security-Policy", csp);
    return result;
  };
  if (!isSupabaseConfigured()) return createResponse();

  let response = createResponse();
  const { url, publishableKey } = getSupabasePublicConfig();
  const supabase = createServerClient(url, publishableKey, {
    auth: { flowType: "pkce" },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookies, headers) {
        cookies.forEach(({ name, value }) => request.cookies.set(name, value));
        requestHeaders.set("cookie", request.cookies.toString());
        response = createResponse();
        cookies.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([name, value]) =>
          response.headers.set(name, value),
        );
      },
    },
  });

  // getClaims verifies the JWT and lets Supabase SSR refresh expired sessions.
  // A temporary Supabase outage should not prevent public/static routes from rendering.
  try {
    await supabase.auth.getClaims();
  } catch (error) {
    console.error("Supabase session refresh failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
  }
  return response;
}
