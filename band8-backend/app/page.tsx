const endpointCards = [
  {
    title: "Create inspection",
    method: "POST /api/inspect",
    body: '{ "url": "https://example.com" }',
  },
  {
    title: "Poll a job",
    method: "GET /api/inspect/:jobId",
    body: "Returns status, live stream URL, report, and errors.",
  },
  {
    title: "View history",
    method: "GET /api/history",
    body: "Returns previous in-memory jobs for demos.",
  },
  {
    title: "Report inspection",
    method: "POST /api/report",
    body: "Submits a completed suspicious inspection to Slack or the local demo store.",
  },
  {
    title: "View reports",
    method: "GET /api/reports",
    body: "Lists locally stored evidence bundles when Slack is not configured.",
  },
];

export default function HomePage() {
  return (
    <main className="shell">
      <section className="hero">
        <span className="eyebrow">phishCentral MVP Backend</span>
        <h1>Inspect links remotely before users ever open them locally.</h1>
        <p>
          This Next.js app powers the phishCentral browser extension. It validates URLs,
          launches a read-only TinyFish automation run, exposes a live inspection
          stream, and produces a hybrid phishing verdict backed by heuristics plus
          OpenAI.
        </p>
      </section>

      <section className="grid">
        <article className="card">
          <h2>Read-only policy</h2>
          <p>
            TinyFish runs are instructed not to enter credentials, submit forms,
            download files, approve permissions, or complete payments. Pages asking
            for sensitive input are flagged and treated as risky.
          </p>
        </article>

        <article className="card">
          <h2>Verdict pipeline</h2>
          <p>
            phishCentral combines deterministic URL heuristics, TinyFish observations, and a
            structured OpenAI synthesis step to generate explainable reports.
          </p>
        </article>

        <article className="card">
          <h2>Extension UX</h2>
          <p>
            The Chrome extension creates a job, polls for updates, renders the live
            stream while inspection is active, and shows a final report with reasons
            and technical findings.
          </p>
        </article>
      </section>

      <section className="grid" style={{ marginTop: 18 }}>
        {endpointCards.map((card) => (
          <article className="card" key={card.method}>
            <h3>{card.title}</h3>
            <p className="inline-code">{card.method}</p>
            <p>{card.body}</p>
          </article>
        ))}
      </section>

      <section className="card" style={{ marginTop: 18 }}>
        <h2>Required environment</h2>
        <ul className="api-list">
          <li>
            <code>OPENAI_API_KEY</code> enables structured explanation synthesis.
          </li>
          <li>
            <code>TINYFISH_API_BASE_URL</code> and <code>TINYFISH_API_KEY</code> enable
            live TinyFish API calls.
          </li>
          <li>
            <code>SLACK_WEBHOOK_URL</code> sends one-click reports to Slack. Without it,
            reports stay available in the local demo store.
          </li>
          <li>
            Without a TinyFish API key, the app falls back to a deterministic mock
            TinyFish adapter so the extension can still be demoed end to end.
          </li>
        </ul>
      </section>
    </main>
  );
}
