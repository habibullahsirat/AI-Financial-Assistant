export function buildContentSecurityPolicy({
  nonce,
  development = false,
  supabaseUrl = "",
}) {
  const connectSources = ["'self'"];
  if (supabaseUrl) {
    try {
      const url = new URL(supabaseUrl);
      const isLocalHttp =
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname);
      if (url.protocol === "https:" || isLocalHttp)
        connectSources.push(
          url.origin,
          `${url.protocol === "https:" ? "wss:" : "ws:"}//${url.host}`,
        );
    } catch {
      /* Invalid deployment configuration is also handled by Supabase config validation. */
    }
  }
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}' 'unsafe-inline'`,
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connectSources.join(" ")}`,
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    ...(development ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}
