const DEFAULT_DASHBOARD_PATH = "/dashboard";

export function safeAppPath(
  value: string | null | undefined,
  options: { allowPasswordReset?: boolean } = {},
): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return DEFAULT_DASHBOARD_PATH;
  }

  let parsed: URL;
  try {
    parsed = new URL(value, "https://fintrack.invalid");
  } catch {
    return DEFAULT_DASHBOARD_PATH;
  }

  if (parsed.origin !== "https://fintrack.invalid") {
    return DEFAULT_DASHBOARD_PATH;
  }

  const isDashboardPath =
    parsed.pathname === "/dashboard" || parsed.pathname.startsWith("/dashboard/");
  const isPasswordReset =
    options.allowPasswordReset === true && parsed.pathname === "/reset-password";

  if (!isDashboardPath && !isPasswordReset) {
    return DEFAULT_DASHBOARD_PATH;
  }

  return `${parsed.pathname}${parsed.search}`;
}
