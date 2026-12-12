import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { hasValidSameOrigin } from "@/lib/ai/origin.mjs";

const COOKIE = "fintrack-ai-privacy-consent";
const headers = { "Cache-Control": "private, no-store" };

export async function POST(request: Request) {
  if (!hasValidSameOrigin(request.url, request.headers.get("origin"))) return NextResponse.json({ error: "Invalid request origin." }, { status: 403, headers });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400, headers }); }
  if (!body || typeof body !== "object" || !["accept", "withdraw"].includes(String((body as { action?: unknown }).action)))
    return NextResponse.json({ error: "Invalid request." }, { status: 400, headers });
  const action = (body as { action: "accept" | "withdraw" }).action;
  const response = NextResponse.json({ ok: true }, { headers });
  if (action === "accept") response.cookies.set(COOKIE, "accepted-v1", {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 365,
  });
  else response.cookies.delete(COOKIE);
  return response;
}
