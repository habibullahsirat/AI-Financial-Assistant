import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getTodayDateOnly } from "@/lib/finance/dates";
import { materializeDueOccurrences } from "@/lib/recurring/service";

export async function POST(request: Request) {
  const expected = process.env.RECURRING_JOB_SECRET?.trim();
  if (!expected || expected.length < 32)
    return NextResponse.json(
      { error: "Recurring job is not configured." },
      { status: 503 },
    );
  const authorization = request.headers.get("authorization") ?? "";
  const supplied = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b))
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try {
    const result = await materializeDueOccurrences(
      getTodayDateOnly(),
      undefined,
      500,
    );
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "Due schedules could not be prepared." },
      { status: 500 },
    );
  }
}
