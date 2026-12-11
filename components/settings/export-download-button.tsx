"use client";

import { useState } from "react";
import { exportFileName } from "@/lib/exports/rules.mjs";

export function ExportDownloadButton({ format, dataset, label }: { format: "json" | "csv"; dataset?: string; label: string }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  async function download() {
    setPending(true); setMessage(""); setFailed(false);
    const query = new URLSearchParams({ format, ...(dataset ? { dataset } : {}) });
    try {
      const response = await fetch(`/api/dashboard/settings/export?${query}`, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(body?.error ?? "The export could not be downloaded. Please try again.");
      }
      const blob = await response.blob();
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement("a"); anchor.href = href; anchor.download = exportFileName(format, dataset); anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 60_000); setMessage("Your export is ready.");
    } catch (error) {
      setFailed(true); setMessage(error instanceof Error ? error.message : "The export could not be downloaded. Please try again.");
    } finally { setPending(false); }
  }
  return <div className="export-action"><button className="button button-small" type="button" disabled={pending} onClick={download}>{pending ? "Preparing…" : label}</button>{message&&<span role={failed?"alert":"status"}>{message}</span>}</div>;
}
