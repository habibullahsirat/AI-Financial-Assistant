"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const items = [
  ["/dashboard", "Overview"],
  ["/dashboard/transactions", "Transactions"],
  ["/dashboard/reports", "Reports"],
  ["/dashboard/ai-assistant", "AI Assistant"],
  ["/dashboard/goals", "Savings goals"],
  ["/dashboard/recurring", "Recurring"],
  ["/dashboard/budgets", "Budgets"],
  ["/dashboard/categories", "Categories"],
  ["/dashboard/settings", "Settings"],
] as const;

export function DashboardNavigation() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function linkIsActive(href: string) {
    return href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  }

  return <>
    <button
      ref={triggerRef}
      type="button"
      className="mobile-nav-trigger"
      aria-expanded={open}
      aria-controls="dashboard-primary-navigation"
      onClick={() => setOpen((value) => !value)}
    >
      <span className="mobile-nav-trigger-icon" aria-hidden="true"><i /><i /><i /></span>
      <span>{open ? "Close menu" : "Menu"}</span>
    </button>
    <nav id="dashboard-primary-navigation" className={`dashboard-navigation${open ? " is-open" : ""}`} aria-label="Primary navigation">
      {items.map(([href, label]) => <Link
        href={href}
        key={href}
        aria-current={linkIsActive(href) ? "page" : undefined}
        onClick={() => setOpen(false)}
      ><span className={`nav-glyph nav-glyph-${href.split("/").at(-1)}`} aria-hidden="true" />{label}</Link>)}
    </nav>
  </>;
}
