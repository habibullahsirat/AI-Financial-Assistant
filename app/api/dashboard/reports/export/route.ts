import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { ensureProfile } from "@/lib/profile/service";
import { listCategories } from "@/lib/transactions/service";
import { getTodayDateOnly, formatDateOnly } from "@/lib/finance/dates";
import { getAllReportTransactions } from "@/lib/reports/service";
import { parseReportQuery, type ReportQuery } from "@/lib/reports/validation";
import { reportCsv } from "@/lib/reports/csv.mjs";
import { consumeFinancialExportQuota } from "@/lib/exports/rate-limit";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  try {
    await ensureProfile(user);
  } catch {
    return NextResponse.json(
      {
        error:
          "Your account data is temporarily unavailable. Please try again shortly.",
      },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  let quota;
  try {
    quota = await consumeFinancialExportQuota(user.id);
  } catch (error) {
    console.error("FinTrack export quota check failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return NextResponse.json(
      {
        error: "Exports are temporarily unavailable. Please try again shortly.",
      },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (!quota.allowed)
    return NextResponse.json(
      { error: "Too many exports were requested. Try again in a few minutes." },
      {
        status: 429,
        headers: {
          "Cache-Control": "private, no-store",
          "Retry-After": String(quota.retry_after),
        },
      },
    );
  const url = new URL(request.url);
  const params: ReportQuery = Object.fromEntries(
    [
      "period",
      "month",
      "year",
      "startDate",
      "endDate",
      "type",
      "category",
      "minAmount",
      "maxAmount",
      "q",
      "compareStart",
      "compareEnd",
    ].map((key) => [key, url.searchParams.get(key) ?? undefined]),
  );
  const categories = await listCategories(user.id);
  const parsed = parseReportQuery(params, getTodayDateOnly(), categories);
  if (parsed.error || !parsed.period || !parsed.filters)
    return NextResponse.json(
      { error: parsed.error ?? "Invalid report filters." },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  try {
    const transactions = await getAllReportTransactions(
      user.id,
      parsed.period,
      parsed.filters,
    );
    const csv = reportCsv(
      transactions.map((transaction) => ({
        date: formatDateOnly(transaction.transactionDate),
        description: transaction.description,
        type: transaction.type,
        category: transaction.category.name,
        amount: transaction.amount.toFixed(2),
      })),
    );
    const filename = `fintrack-report-${parsed.period.start}-to-${parsed.period.end}.csv`;
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "EXPORT_LIMIT")
      return NextResponse.json(
        {
          error:
            "This export is too large. Narrow the reporting period or filters.",
        },
        { status: 413, headers: { "Cache-Control": "private, no-store" } },
      );
    console.error("FinTrack report export failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return NextResponse.json(
      { error: "The report could not be exported." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
