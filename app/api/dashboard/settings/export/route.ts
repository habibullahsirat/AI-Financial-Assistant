import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { ensureProfile } from "@/lib/profile/service";
import { consumeFinancialExportQuota } from "@/lib/exports/rate-limit";
import {
  getPersonalDataCsv,
  getPersonalDataExport,
} from "@/lib/exports/service";
import { exportFileName, validateExportRequest } from "@/lib/exports/rules.mjs";

const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
const fail = (
  message: string,
  status: number,
  extra: Record<string, string> = {},
) =>
  NextResponse.json(
    { error: message },
    { status, headers: { ...privateHeaders, ...extra } },
  );

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return fail("Authentication required.", 401);
  try {
    await ensureProfile(user);
  } catch {
    return fail(
      "Your account data is temporarily unavailable. Please try again shortly.",
      503,
    );
  }
  const parsed = validateExportRequest(request.nextUrl.searchParams);
  if (!parsed.ok) return fail(parsed.message, 400);
  let quota;
  try {
    quota = await consumeFinancialExportQuota(user.id);
  } catch (error) {
    console.error("Financial export quota check failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return fail(
      "Exports are temporarily unavailable. Please try again shortly.",
      503,
    );
  }
  if (!quota.allowed)
    return fail(
      "Too many exports were requested. Try again in a few minutes.",
      429,
      { "Retry-After": String(quota.retry_after) },
    );
  try {
    if (parsed.format === "json") {
      const archive = await getPersonalDataExport(user.id, user.email ?? null);
      return new Response(JSON.stringify(archive, null, 2), {
        headers: {
          ...privateHeaders,
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${exportFileName("json")}"`,
        },
      });
    }
    const csv = await getPersonalDataCsv(
      user.id,
      user.email ?? null,
      parsed.dataset,
    );
    return new Response(csv, {
      headers: {
        ...privateHeaders,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exportFileName("csv", parsed.dataset)}"`,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "EXPORT_LIMIT")
      return fail(
        parsed.format === "json"
          ? "The JSON archive exceeds 50,000 total records. Download individual CSV datasets instead."
          : "This CSV dataset exceeds 100,000 records. Use the filtered report export for a narrower transaction download.",
        413,
      );
    console.error("Personal data export failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return fail(
      "Your data could not be exported right now. Please try again.",
      500,
    );
  }
}
