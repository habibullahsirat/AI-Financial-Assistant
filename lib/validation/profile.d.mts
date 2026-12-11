export function validateDisplayName(
  value: unknown,
): { ok: true; value: string } | { ok: false; message: string };
