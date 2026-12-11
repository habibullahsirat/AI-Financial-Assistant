import type { ChatTurn } from "./types";

export const MAX_MESSAGE_LENGTH: number;
export const MAX_HISTORY_TURNS: number;
export const MAX_REQUEST_BYTES: number;
export function parseChatRequest(value: unknown):
  | { ok: true; message: string; history: ChatTurn[] }
  | { ok: false };
export function parseProviderText(value: unknown): string | null;
export function isFinancialQuestion(message: string, history?: ChatTurn[]): boolean;
