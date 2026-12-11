import { csvCell } from "../reports/csv.mjs";

export const EXPORT_DATASETS = Object.freeze([
  "categories",
  "transactions",
  "budgets",
  "recurring-rules",
  "recurring-occurrences",
  "savings-goals",
  "savings-goal-activities",
]);

export function validateExportRequest(params) {
  const format = params.get("format");
  const dataset = params.get("dataset");
  if (format === "json" && dataset === null)
    return { ok: true, format, dataset: null };
  if (format === "csv" && dataset && EXPORT_DATASETS.includes(dataset))
    return { ok: true, format, dataset };
  return {
    ok: false,
    message: "Choose a supported export format and dataset.",
  };
}

export function tableCsv(headers, rows) {
  return `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export function exportFileName(format, dataset = "all-data") {
  return `fintrack-${dataset}.${format}`;
}

export function versionedExportEnvelope(data, email, generatedAt) {
  return {
    formatVersion: 1,
    generatedAt,
    application: "FinTrack",
    dateSemantics: {
      calendarDates: "ISO 8601 YYYY-MM-DD calendar dates",
      timestamps: "UTC ISO 8601 timestamps",
      money: "BDT decimal strings with two fractional digits",
    },
    account: { email },
    data,
  };
}
