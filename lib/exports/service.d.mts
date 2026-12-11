import type { ExportDataset } from "./rules.mjs";
export function getPersonalDataExport(
  userId: string,
  email: string | null,
): Promise<unknown>;
export function getPersonalDataCsv(
  userId: string,
  email: string | null,
  dataset: ExportDataset,
): Promise<string>;
