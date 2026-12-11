import Link from "next/link";

export function AuthShell({ title, intro, children, footer }: {
  title: string; intro: string; children: React.ReactNode; footer: React.ReactNode;
}) {
  return <main className="auth-page"><section className="auth-card">
    <Link className="brand" href="/"><span className="brand-mark"><span /><span /><span /></span>FinTrack</Link>
    <p className="eyebrow auth-eyebrow"><span className="eyebrow-dot" />ACCOUNT ACCESS</p>
    <h1>{title}</h1><p className="auth-intro">{intro}</p>{children}<div className="auth-footer">{footer}</div>
  </section></main>;
}
