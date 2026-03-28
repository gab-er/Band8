import type { FlowAnalysisReport } from "@/types";

type FlowSummaryBannerProps = {
  flowAnalysis: FlowAnalysisReport;
};

export function FlowSummaryBanner({ flowAnalysis }: FlowSummaryBannerProps) {
  const verdictTone =
    flowAnalysis.overallRisk === "High Risk"
      ? "verdict-high"
      : flowAnalysis.overallRisk === "Suspicious"
        ? "verdict-suspicious"
        : "verdict-safe";
  const suspiciousStep =
    flowAnalysis.firstSuspiciousStepIndex !== null
      ? flowAnalysis.firstSuspiciousStepIndex + 1
      : null;

  return (
    <section
      className={`panel flow-banner ${
        flowAnalysis.overallRisk === "High Risk" ? "flow-banner-danger" : "flow-banner-neutral"
      }`}
    >
      <p className="eyebrow">Flow analysis</p>
      <h2 className="section-title">
        {suspiciousStep ? `This flow becomes risky at step ${suspiciousStep}` : "No suspicious step found"}
      </h2>
      <p className="muted">{flowAnalysis.summary}</p>
      <div className="action-row">
        <div className={`verdict-badge ${verdictTone}`}>{flowAnalysis.overallRisk}</div>
        {suspiciousStep ? (
          <div className="status-badge status-failed">Suspicion begins here</div>
        ) : null}
      </div>
      <ul className="list compact-list">
        {flowAnalysis.findings.map((finding) => (
          <li key={finding}>{finding}</li>
        ))}
      </ul>
      {flowAnalysis.recommendation ? (
        <p className="success-callout">{flowAnalysis.recommendation}</p>
      ) : null}
    </section>
  );
}
