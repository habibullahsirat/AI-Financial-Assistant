import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth/session";
import { ensureProfile } from "@/lib/profile/service";
import { getGeminiConfig } from "@/lib/ai/config";
import { getFinancialContext } from "@/lib/ai/financial-context";
import { generateFinancialAnswer, GeminiUnavailableError } from "@/lib/ai/gemini";
import { consumeAiChatQuota } from "@/lib/ai/rate-limit";
import { MAX_REQUEST_BYTES, parseChatRequest, isFinancialQuestion } from "@/lib/ai/validation.mjs";

const COOKIE = "fintrack-ai-privacy-consent";
const privateHeaders = { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" };
function errorResponse(error: string, status: number, extra: Record<string, string> = {}) {
  return NextResponse.json({ error }, { status, headers: { ...privateHeaders, ...extra } });
}

async function readBoundedBody(request: Request) {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_REQUEST_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const combined = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { combined.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(combined);
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Please sign in to use FinTrack AI.", 401);
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin)
        return errorResponse("Invalid request origin.", 403);
    } catch {
      return errorResponse("Invalid request origin.", 403);
    }
  }
  if ((await cookies()).get(COOKIE)?.value !== "accepted-v1")
    return errorResponse("Review and accept the AI privacy notice before sending a question.", 428);
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json"))
    return errorResponse("Invalid request format.", 415);
  const raw = await readBoundedBody(request);
  if (!raw) return errorResponse("This request is too large.", 413);
  let parsedBody: unknown;
  try { parsedBody = JSON.parse(raw); } catch { return errorResponse("Invalid request.", 400); }
  const parsed = parseChatRequest(parsedBody);
  if (!parsed.ok) return errorResponse("Enter a question and try again.", 400);
  if (!isFinancialQuestion(parsed.message, parsed.history))
    return NextResponse.json({ answer: "I can help with your recorded transactions, budgets, savings goals, and recurring schedules. Try asking about one of those." }, { headers: privateHeaders });
  if (!getGeminiConfig()) return errorResponse("FinTrack AI is not enabled. It requires Gemini API Paid Services for financial information; ask the site administrator to configure it.", 503);

  try {
    await ensureProfile(user);
    const quota = await consumeAiChatQuota(user.id);
    if (!quota.allowed) return errorResponse("You have reached the current AI request limit. Please try again later.", 429, { "Retry-After": String(quota.retry_after) });
    const context = await getFinancialContext(user.id, parsed.message, parsed.history);
    const answer = await generateFinancialAnswer(parsed.history, parsed.message, context);
    return NextResponse.json({ answer }, { headers: privateHeaders });
  } catch (error) {
    if (error instanceof GeminiUnavailableError) {
      if (error.kind === "configuration") return errorResponse("FinTrack AI is not enabled. It requires Gemini API Paid Services for financial information; ask the site administrator to configure it.", 503);
      if (error.kind === "rate-limit") return errorResponse("You have reached the current AI request limit. Please try again later.", 429);
      return errorResponse("FinTrack AI is temporarily unavailable. Please try again later.", 503);
    }
    console.error("FinTrack AI request failed", { errorType: error instanceof Error ? error.name : "unknown" });
    return errorResponse("FinTrack could not load your financial information. Please try again later.", 503);
  }
}
