import { FlowStepCard } from "@/components/FlowStepCard";
import { FlowSummaryBanner } from "@/components/FlowSummaryBanner";
import type { FlowAnalysisReport } from "@/types";

type FlowAnalysisTabProps = {
  flowAnalysis: FlowAnalysisReport;
  activeStepIndex: number;
  onSelectStep: (index: number) => void;
};

export function FlowAnalysisTab({
  flowAnalysis,
  activeStepIndex,
  onSelectStep,
}: FlowAnalysisTabProps) {
  const activeStep = flowAnalysis.steps[activeStepIndex] ?? null;

  return (
    <section className="flow-analysis-shell">
      <FlowSummaryBanner flowAnalysis={flowAnalysis} />

      <section className="panel">
        <div className="stream-header">
          <div>
            <p className="eyebrow">Flow journey</p>
            <h2 className="section-title">
              phishCentral followed the flow in a remote browser without entering real data
            </h2>
          </div>
        </div>

        <div className="flow-layout">
          <div className="flow-rail">
            {flowAnalysis.steps.map((step) => (
              <FlowStepCard
                key={`${step.index}-${step.action}`}
                active={step.index === activeStepIndex}
                isSuspicionStart={step.index === flowAnalysis.firstSuspiciousStepIndex}
                onClick={() => onSelectStep(step.index)}
                step={step}
              />
            ))}
          </div>

          {activeStep ? (
            <div className="replay-sidebar flow-detail">
              <div className="geo-shot">
                {activeStep.screenshotBase64 ? (
                  <img alt={`Flow step ${activeStep.index + 1}`} src={activeStep.screenshotBase64} />
                ) : (
                  <div className="stream-placeholder">
                    TinyFish did not return a screenshot for this step.
                  </div>
                )}
              </div>

              <div className="detail-row">
                <span>Step type</span>
                <code>{activeStep.stepType}</code>
              </div>
              <div className="detail-row">
                <span>Risk</span>
                <code>{activeStep.riskLevel}</code>
              </div>
              <div className="detail-row">
                <span>URL</span>
                <code>{activeStep.url || "Unavailable"}</code>
              </div>
              <div className="detail-row">
                <span>Domain</span>
                <code>{activeStep.domain || "Unavailable"}</code>
              </div>
              <p className="muted block">
                {activeStep.visibleTextSummary || "No visible-text summary was returned for this step."}
              </p>

              <ul className="list compact-list">
                {activeStep.reasons.map((reason) => (
                  <li key={`${activeStep.index}-${reason}`}>{reason}</li>
                ))}
              </ul>

              <div className="report-grid">
                <article className="subpanel">
                  <h3>Indicators</h3>
                  <ul className="list compact-list">
                    <li>Credentials: {activeStep.requestedCredentials ? "Yes" : "No"}</li>
                    <li>Payment: {activeStep.requestedPayment ? "Yes" : "No"}</li>
                    <li>OTP: {activeStep.requestedOtp ? "Yes" : "No"}</li>
                    <li>Permissions: {activeStep.requestedPermissions ? "Yes" : "No"}</li>
                    <li>Download: {activeStep.requestedDownload ? "Yes" : "No"}</li>
                    <li>HTTPS: {activeStep.isHttps === false ? "No" : "Yes"}</li>
                  </ul>
                </article>
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </section>
  );
}
