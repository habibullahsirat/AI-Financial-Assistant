export const EXPORT_DATASETS: readonly [
  "categories",
  "transactions",
  "budgets",
  "recurring-rules",
  "recurring-occurrences",
  "savings-goals",
  "savings-goal-activities",
];
export type ExportDataset = (typeof EXPORT_DATASETS)[number];
export type ExportRequest =
  | { ok: true; format: "csv"; dataset: ExportDataset }
  | { ok: true; format: "json"; dataset: null }
  | { ok: false; message: string };
export function validateExportRequest(params: URLSearchParams): ExportRequest;
export function tableCsv(headers: string[], rows: string[][]): string;
export function exportFileName(
  format: "csv" | "json",
  dataset?: string,
): string;
export function versionedExportEnvelope(
  data: unknown,
  email: string | null,
  generatedAt: string,
): {
  formatVersion: number;
  generatedAt: string;
  application: string;
  dateSemantics: { calendarDates: string; timestamps: string; money: string };
  account: { email: string | null };
  data: unknown;
};
