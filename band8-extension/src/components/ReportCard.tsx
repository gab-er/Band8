import type { InspectionReport } from "@/types";

type ReportCardProps = {
  report: InspectionReport;
};

export function ReportCard({ report }: ReportCardProps) {
  const verdictTone =
    report.verdict === "High Risk"
      ? "verdict-high"
      : report.verdict === "Suspicious"
        ? "verdict-suspicious"
        : "verdict-safe";

  return (
    <section className="panel report-shell">
      <div className="report-header">
        <div>
          <p className="eyebrow">Explainable verdict</p>
          <h2 className="report-title">{report.verdict}</h2>
        </div>
        <div className={`verdict-badge ${verdictTone}`}>{report.confidence} confidence</div>
      </div>

      <p className="panel-kicker">
        {report.verdict === "Safe"
          ? "phishCentral inspected this link safely in a remote browser."
          : "This link looks suspicious because…"}
      </p>
      <p className="summary">{report.summary}</p>

      <div className="report-grid">
        <article className="subpanel">
          <h3>Reasons</h3>
          <ul className="list">
            {report.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </article>

        <article className="subpanel">
          <h3>URL details</h3>
          <div className="detail-row">
            <span>Input</span>
            <code>{report.inputUrl}</code>
          </div>
          <div className="detail-row">
            <span>Normalized</span>
            <code>{report.normalizedUrl}</code>
          </div>
          <div className="detail-row">
            <span>Final destination</span>
            <code>{report.finalUrl || "Not resolved"}</code>
          </div>
          <div className="detail-row">
            <span>Timestamp</span>
            <code>{new Date(report.timestamp).toLocaleString()}</code>
          </div>
        </article>
      </div>

      <div className="report-grid">
        <article className="subpanel">
          <h3>Heuristic findings</h3>
          <ul className="list">
            <li>Shortener: {report.heuristics.isShortener ? "Yes" : "No"}</li>
            <li>Suspicious TLD: {report.heuristics.hasSuspiciousTld ? "Yes" : "No"}</li>
            <li>Login prompt: {report.heuristics.hasLoginForm ? "Yes" : "No"}</li>
            <li>Payment prompt: {report.heuristics.hasPaymentPrompt ? "Yes" : "No"}</li>
            <li>Redirect count: {report.heuristics.redirectCount}</li>
            <li>
              Brand/domain mismatch: {report.heuristics.brandDomainMismatch ? "Yes" : "No"}
            </li>
            <li>Urgency language: {report.heuristics.urgencyLanguage ? "Yes" : "No"}</li>
            <li>
              Permission pressure: {report.heuristics.suspiciousPermissions ? "Yes" : "No"}
            </li>
            <li>Initial risk score: {report.heuristics.initialRiskScore}</li>
          </ul>
        </article>

        <article className="subpanel">
          <h3>TinyFish findings</h3>
          <ul className="list">
            <li>Page title: {report.tinyfishFindings.pageTitle || "Unavailable"}</li>
            <li>
              Requested credentials:{" "}
              {report.tinyfishFindings.requestedCredentials ? "Yes" : "No"}
            </li>
            <li>
              Requested payment: {report.tinyfishFindings.requestedPayment ? "Yes" : "No"}
            </li>
            <li>
              Requested permissions:{" "}
              {report.tinyfishFindings.requestedPermissions ? "Yes" : "No"}
            </li>
            <li>
              Redirect chain:{" "}
              {report.tinyfishFindings.redirectChain.length > 0
                ? report.tinyfishFindings.redirectChain.join(" -> ")
                : "None observed"}
            </li>
          </ul>
          <p className="muted block">{report.tinyfishFindings.visibleTextSummary}</p>
        </article>
      </div>
    </section>
  );
}
