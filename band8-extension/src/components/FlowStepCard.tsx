import type { FlowStepAnalysis } from "@/types";

type FlowStepCardProps = {
  step: FlowStepAnalysis;
  active: boolean;
  isSuspicionStart: boolean;
  onClick: () => void;
};

export function FlowStepCard({
  step,
  active,
  isSuspicionStart,
  onClick,
}: FlowStepCardProps) {
  return (
    <button
      className={`flow-step-card ${active ? "flow-step-active" : ""} ${
        isSuspicionStart ? "flow-step-warning" : ""
      }`}
      onClick={onClick}
      type="button"
    >
      <div className="flow-step-header">
        <strong>Step {step.index + 1}</strong>
        <span className={`status-badge status-${step.riskLevel === "high" ? "failed" : step.riskLevel === "medium" ? "queued" : "completed"}`}>
          {step.riskLevel}
        </span>
      </div>
      <span>{step.stepType}</span>
      <span>{step.action}</span>
      {isSuspicionStart ? <em>Suspicion begins here</em> : null}
    </button>
  );
}
