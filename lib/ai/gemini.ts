import "server-only";
import { GoogleGenAI } from "@google/genai";
import type { ChatTurn } from "./types";
import { getGeminiConfig } from "./config";
import { FINTRACK_SYSTEM_INSTRUCTIONS } from "./prompts";
import { parseProviderText } from "./validation.mjs";

let cachedClient: { key: string; client: GoogleGenAI } | null = null;

export class GeminiUnavailableError extends Error {
  constructor(readonly kind: "configuration" | "rate-limit" | "provider") {
    super(kind);
  }
}

function clientFor(apiKey: string) {
  if (!cachedClient || cachedClient.key !== apiKey)
    cachedClient = { key: apiKey, client: new GoogleGenAI({ apiKey, httpOptions: { timeout: 20_000, retryOptions: { attempts: 1 } } }) };
  return cachedClient.client;
}

export async function generateFinancialAnswer(
  history: ChatTurn[],
  message: string,
  financialContext: unknown,
) {
  const config = getGeminiConfig();
  if (!config) throw new GeminiUnavailableError("configuration");
  try {
    const historyText = history.map(({ role, content }) => `${role === "assistant" ? "Assistant" : "User"}: ${content}`).join("\n");
    const response = await clientFor(config.apiKey).interactions.create({
      model: config.model,
      input: `${historyText ? `Unverified prior conversation for follow-up context only:\n${historyText}\n\n` : ""}Verified financial context (calculated by FinTrack):\n${JSON.stringify(financialContext)}\n\nCurrent question: ${message}`,
      system_instruction: FINTRACK_SYSTEM_INSTRUCTIONS,
      generation_config: { max_output_tokens: 700 },
      store: false,
      automatic_continuation: false,
    });
    const text = parseProviderText(response.output_text);
    if (!text) throw new GeminiUnavailableError("provider");
    return text;
  } catch (error) {
    if (error instanceof GeminiUnavailableError) throw error;
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 0;
    if (status === 429) throw new GeminiUnavailableError("rate-limit");
    throw new GeminiUnavailableError("provider");
  }
}
