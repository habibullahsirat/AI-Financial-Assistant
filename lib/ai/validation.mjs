export const MAX_MESSAGE_LENGTH = 1200;
export const MAX_HISTORY_TURNS = 8;
export const MAX_REQUEST_BYTES = 16_000;

export function parseChatRequest(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false };
  const body = value;
  if (Object.keys(body).some((key) => !["message", "history"].includes(key))) return { ok: false };
  if (typeof body.message !== "string") return { ok: false };
  const message = body.message.trim();
  if (!message || message.length > MAX_MESSAGE_LENGTH) return { ok: false };
  if (!Array.isArray(body.history) || body.history.length > MAX_HISTORY_TURNS) return { ok: false };
  const history = [];
  for (const turn of body.history) {
    if (!turn || typeof turn !== "object" || Array.isArray(turn)) return { ok: false };
    const item = turn;
    if (Object.keys(item).some((key) => !["role", "content"].includes(key))) return { ok: false };
    if ((item.role !== "user" && item.role !== "assistant") || typeof item.content !== "string" || !item.content.trim() || item.content.length > MAX_MESSAGE_LENGTH) return { ok: false };
    history.push({ role: item.role, content: item.content.trim() });
  }
  if (history.some((turn, index) => turn.role === history[index - 1]?.role)) return { ok: false };
  if (history.length && history.at(-1)?.role !== "assistant") return { ok: false };
  return { ok: true, message, history };
}

export function parseProviderText(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length > 0 && text.length <= 8_000 ? text : null;
}

export function isFinancialQuestion(message, history = []) {
  const previousQuestions = history.filter((turn) => turn.role === "user").map((turn) => turn.content).join(" ");
  return /\b(financ(e|es|ial)|money|spend|spent|spending|expense|expenses|income|cash flow|transaction|transactions|category|categories|budget|budgets|limit|limits|goal|goals|saving|savings|allocated|allocation|recurring|schedule|expected|upcoming|due|compare|month|balance)\b/i.test(`${previousQuestions} ${message}`);
}
