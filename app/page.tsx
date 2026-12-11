
const features = [
  {
    number: "01",
    title: "See where it goes",
    description:
      "Bring your income and everyday spending into one clear, organized view.",
    icon: "↗",
  },
  {
    number: "02",
    title: "Make a plan that fits",
    description:
      "Set thoughtful monthly budgets around the things that matter to you.",
    icon: "◷",
  },
  {
    number: "03",
    title: "Move toward more",
    description:
      "Give your savings goals a place in your financial picture.",
    icon: "⌁",
  },
  {
    number: "04",
    title: "Understand the whole",
    description:
      "Turn your financial activity into straightforward, useful reports.",
    icon: "▥",
  },
];

function Brand({ light = false }: { light?: boolean }) {
  return (
    <a className={`brand${light ? " brand-light" : ""}`} href="#top" aria-label="FinTrack home">
      <span className="brand-mark" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span>fintrack</span>
    </a>
  );
}

export default async function Home() {
  return (
    <>
      <header className="site-header" id="top">
        <div className="header-inner">
          <Brand />
          <nav className="main-nav" aria-label="Main navigation">
            <a href="#features">Features</a>
            <a href="#about">About</a>
            <a href="/login">Sign in</a>
          </nav>
          <a className="button button-small" href="/register">
            Create account <span aria-hidden="true">↗</span>
          </a>
        </div>
      </header>

      <main>
        <section className="hero section-wrap" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-dot" /> A clearer way to money</p>
            <h1 id="hero-title">
              Your money,<br />
              <span>in a better place.</span>
            </h1>
            <p className="hero-description">
              Track what comes in, understand what goes out, and make room for
              what matters next. All in one calm, considered workspace.
            </p>
            <div className="hero-actions">
              <a className="button" href="/register">
                Create your account <span aria-hidden="true">↗</span>
              </a>
              <a className="text-link" href="#about">A little about FinTrack <span aria-hidden="true">↓</span></a>
            </div>
            <div className="hero-note">
              <span className="note-icon" aria-hidden="true">✳</span>
              <span>Track transactions, plan budgets, and follow savings goals in one place.</span>
            </div>
          </div>

          <div className="hero-art" aria-label="Illustration of an organized financial overview">
            <div className="art-orbit orbit-one" />
            <div className="art-orbit orbit-two" />
            <div className="art-sun" />
            <div className="dashboard-card">
              <div className="card-topline">
                <span className="card-label">YOUR FINANCIAL PICTURE</span>
                <span className="card-menu" aria-hidden="true">•••</span>
              </div>
              <div className="card-title">A little more clarity.</div>
              <div className="chart-area" aria-hidden="true">
                <div className="chart-grid"><i /><i /><i /></div>
                <svg viewBox="0 0 420 138" role="presentation" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#7dbb9d" stopOpacity=".25" />
                      <stop offset="100%" stopColor="#7dbb9d" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d="M0 112 C30 105 39 86 68 91 S108 105 136 74 S182 87 207 61 S248 69 275 48 S315 57 345 29 S387 39 420 10 V138 H0Z" fill="url(#chartFill)" />
                  <path d="M0 112 C30 105 39 86 68 91 S108 105 136 74 S182 87 207 61 S248 69 275 48 S315 57 345 29 S387 39 420 10" fill="none" stroke="#27684f" strokeWidth="3" strokeLinecap="round" />
                  <circle cx="345" cy="29" r="5" fill="#fff" stroke="#27684f" strokeWidth="3" />
                </svg>
              </div>
              <div className="chart-labels"><span>JAN</span><span>FEB</span><span>MAR</span><span>APR</span><span>MAY</span><span>JUN</span></div>
              <div className="card-divider" />
              <div className="card-footer">
                <div className="legend"><span className="legend-dot" /> Your progress</div>
                <span className="preview-tag">ILLUSTRATIVE PRODUCT PREVIEW</span>
              </div>
            </div>
            <div className="floating-note"><span className="floating-icon">✦</span><span>Make every<br />decision count.</span></div>
            <span className="art-caption">A more intentional relationship with money.</span>
          </div>
        </section>

        <section className="intro-band" id="about">
          <div className="section-wrap intro-inner">
            <p className="eyebrow eyebrow-muted">MONEY, MADE MEANINGFUL</p>
            <p className="intro-statement">
              Good money habits start with <em>understanding.</em> FinTrack is
              being built to make your financial life easier to see, plan, and
              shape—one decision at a time.
            </p>
            <span className="intro-signature">A more considered kind of finance tool <span>✳</span></span>
          </div>
        </section>

        <section className="features-section section-wrap" id="features" aria-labelledby="features-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow"><span className="eyebrow-dot" /> THE FINTRACK APPROACH</p>
              <h2 id="features-title">Clarity for the<br /><em>everyday.</em></h2>
            </div>
            <p className="section-heading-copy">The right perspective can make all the difference. We’re creating simple tools to help you find yours.</p>
          </div>
          <div className="feature-grid">
            {features.map((feature) => (
              <article className="feature-card" key={feature.number}>
                <div className="feature-card-top"><span>{feature.number}</span><span className="feature-icon" aria-hidden="true">{feature.icon}</span></div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
                <span className="feature-arrow" aria-hidden="true">↗</span>
              </article>
            ))}
          </div>
        </section>

        <section className="privacy-section" aria-labelledby="privacy-title">
          <div className="section-wrap privacy-inner">
            <div className="privacy-seal" aria-hidden="true"><span>YOUR FINANCES</span><span className="seal-center">✳</span><span>DESERVE CARE</span></div>
            <div className="privacy-copy">
              <p className="eyebrow eyebrow-light"><span className="eyebrow-dot" /> BUILT WITH CARE</p>
              <h2 id="privacy-title">Your financial life<br />is <em>personal.</em></h2>
              <p>FinTrack is being designed around private financial records, secure access, and reporting that makes sense. Because confidence starts with knowing your information is treated with care.</p>
              <a className="privacy-link" href="#top">A thoughtful foundation, from day one <span aria-hidden="true">↗</span></a>
            </div>
            <div className="privacy-detail" aria-hidden="true"><span>01 — PRIVATE BY DESIGN</span><span>02 — CLEAR BY DEFAULT</span><span>03 — YOURS TO SHAPE</span></div>
          </div>
        </section>

        <section className="closing section-wrap">
          <span className="closing-star" aria-hidden="true">✳</span>
          <p className="eyebrow eyebrow-muted">A BETTER VIEW STARTS HERE</p>
          <h2>Make space for<br /><em>what matters.</em></h2>
          <a className="button" href="#features">Explore FinTrack <span aria-hidden="true">↗</span></a>
          <p className="closing-note">FinTrack is in its foundation phase. More to come.</p>
        </section>
      </main>

      <footer className="site-footer">
        <div className="section-wrap footer-inner">
          <div className="footer-brand"><Brand light /><p>A little more clarity<br />for your financial life.</p></div>
          <div className="footer-links"><span>EXPLORE</span><a href="#features">Features</a><a href="#about">About FinTrack</a></div>
          <div className="footer-message">Good things grow<br /><em>with intention.</em></div>
          <div className="footer-bottom"><span>© 2026 FinTrack. Made for a more mindful money life.</span><a href="#top">Back to top ↑</a></div>
        </div>
      </footer>
    </>
  );
}
