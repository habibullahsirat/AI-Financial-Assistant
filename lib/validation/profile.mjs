export function validateDisplayName(value) {
  if (typeof value !== "string")
    return { ok: false, message: "Enter a display name up to 160 characters." };
  const name = value.trim();
  if (!name || name.length > 160)
    return { ok: false, message: "Enter a display name up to 160 characters." };
  return { ok: true, value: name };
}
