export function getGeminiConfig() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim();
  // FinTrack sends personal financial information. Google's current terms for
  // unpaid Gemini API quota prohibit submitting sensitive/personal data.
  if (process.env.GEMINI_PAID_TIER_CONFIRMED?.trim() !== "true") return null;
  if (!apiKey || !model || apiKey.length > 500 || model.length > 100) return null;
  if (!/^[a-zA-Z0-9._-]+$/.test(model)) return null;
  return { apiKey, model };
}
