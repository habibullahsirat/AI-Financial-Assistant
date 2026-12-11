import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { safeAppPath } from "@/lib/auth/redirects";
import { getAppUrl } from "@/lib/env";
import { ensureProfile } from "@/lib/profile/service";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const requestedType = request.nextUrl.searchParams.get("type");
  const requestedNext = request.nextUrl.searchParams.get("next");
  const next = safeAppPath(
    requestedNext ??
      (requestedType === "recovery" ||
      request.nextUrl.searchParams.get("flow") === "recovery"
        ? "/reset-password"
        : undefined),
    { allowPasswordReset: true },
  );
  const isAllowedOtpType =
    requestedType === "recovery" ||
    requestedType === "signup" ||
    requestedType === "email";
  const isRecoveryFlow =
    next === "/reset-password" &&
    request.nextUrl.searchParams.get("flow") === "recovery";
  const failurePath =
    next === "/reset-password"
      ? "/forgot-password?error=invalid-link"
      : "/login?error=confirmation";

  if (!code && !(tokenHash && isAllowedOtpType)) {
    const rawErrorCode = request.nextUrl.searchParams.get("error_code");
    const safeErrorCode =
      rawErrorCode && /^[a-z0-9_-]{1,64}$/i.test(rawErrorCode)
        ? rawErrorCode
        : rawErrorCode
          ? "other"
          : "none";
    console.warn(
      "Supabase auth callback did not include a supported verification value",
      {
        hasCode: Boolean(code),
        hasTokenHash: Boolean(tokenHash),
        type: requestedType ?? "none",
        errorCode: safeErrorCode,
      },
    );
    return NextResponse.redirect(new URL(failurePath, getAppUrl()));
  }

  const supabase = await createClient();
  let user;
  let verifiedRecovery = false;
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("Supabase auth callback verification failed", {
        flow: "pkce",
        status: error.status ?? "unknown",
        code: error.code ?? "unknown",
      });
      return NextResponse.redirect(new URL(failurePath, getAppUrl()));
    }
    user = data.user;
    verifiedRecovery = isRecoveryFlow;
  } else {
    const type = requestedType as EmailOtpType;
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash!,
      type,
    });
    if (error) {
      console.error("Supabase auth callback verification failed", {
        flow: "token_hash",
        status: error.status ?? "unknown",
        code: error.code ?? "unknown",
      });
      return NextResponse.redirect(new URL(failurePath, getAppUrl()));
    }
    user = data.user;
    verifiedRecovery = type === "recovery";
  }

  if (!user) return NextResponse.redirect(new URL(failurePath, getAppUrl()));
  await ensureProfile(user);
  const response = NextResponse.redirect(new URL(next, getAppUrl()));
  if (next === "/reset-password" && verifiedRecovery) {
    response.cookies.set("fintrack-password-recovery", "1", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 900,
    });
  }
  return response;
}
