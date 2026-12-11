import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireFinanceUser } from "@/lib/finance/context";
import { ExportDownloadButton } from "@/components/settings/export-download-button";

const datasets = [
  ["categories","Categories"], ["transactions","Transactions"], ["budgets","Budgets"],
  ["recurring-rules","Recurring rules"], ["recurring-occurrences","Recurring occurrences"],
  ["savings-goals","Savings goals"], ["savings-goal-activities","Savings goal activity"],
] as const;
async function DataExportContent(){await connection();await requireFinanceUser();return <div className="page-content settings-page"><Link href="/dashboard/settings">← Settings</Link><p className="eyebrow"><span className="eyebrow-dot"/>DATA AND PRIVACY</p><h1>Export your data</h1><p className="dashboard-intro">Downloads include only records owned by your signed-in account. Amounts remain exact BDT decimal strings; calendar dates use YYYY-MM-DD and timestamps use UTC.</p><section className="settings-card settings-section"><div><h2>Complete JSON archive</h2><p>Includes account email and supported profile and financial data. This is a portable archive, not a direct database restore file.</p></div><ExportDownloadButton format="json" label="Download JSON archive"/></section><section className="settings-card settings-section"><div><h2>Individual CSV datasets</h2><p>CSV text fields are quoted and protected against spreadsheet formula execution. Each download includes stable IDs to preserve relationships.</p></div><div className="export-dataset-grid">{datasets.map(([dataset,label])=><ExportDownloadButton key={dataset} format="csv" dataset={dataset} label={`Download ${label} CSV`}/>)}</div><p className="export-limits">Exports are limited to 50,000 total records and 10 downloads per account every 15 minutes. Use the application’s filters for report-only exports; this archive includes all dates and statuses.</p></section></div>;}
export default function DataExportPage(){return <Suspense fallback={<div className="loading-shell">Preparing data export…</div>}><DataExportContent/></Suspense>;}
