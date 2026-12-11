import Link from "next/link";

export default async function NotFound() {
  return <main className="page-content" style={{ padding: "12vh 24px" }}><p className="eyebrow">FINTRACK</p><h1>Page not found</h1><p className="dashboard-intro">This page may have moved or is unavailable.</p><Link className="button button-small" href="/">Return home</Link></main>;
}
