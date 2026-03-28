import type { InspectionStep } from "@/types";

type ReplayJourneyTabProps = {
  steps: InspectionStep[];
  activeStepIndex: number;
  autoplay: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onToggleAutoplay: () => void;
  onSelectStep: (index: number) => void;
};

function normalize(value: string | null | undefined) {
  return (value ?? "").toLowerCase();
}

function deriveStepFocus(step: InspectionStep, index: number) {
  const text = `${normalize(step.title)} ${normalize(step.action)} ${normalize(step.summary)}`;

  if (text.includes("login") || text.includes("sign in") || text.includes("credential")) {
    return "Credential checkpoint";
  }

  if (text.includes("payment") || text.includes("billing") || text.includes("invoice")) {
    return "Payment checkpoint";
  }

  if (text.includes("permission") || text.includes("notification")) {
    return "Permission checkpoint";
  }

  if (text.includes("redirect") || text.includes("destination")) {
    return "Redirect trace";
  }

  if (index === 0) {
    return "Landing review";
  }

  return "Flow progression";
}

function deriveStepExplanation(step: InspectionStep, index: number) {
  const text = `${normalize(step.title)} ${normalize(step.action)} ${normalize(step.summary)}`;

  if (index === 0) {
    return "phishCentral opened the submitted link in a remote TinyFish browser and captured the first impression of the landing page without interacting like a real victim.";
  }

  if (text.includes("redirect") || text.includes("destination")) {
    return "phishCentral followed the redirect chain to see where the visitor would really end up and whether the destination changed in a suspicious way.";
  }

  if (text.includes("login") || text.includes("sign in") || text.includes("credential")) {
    return "phishCentral reached a credential step and stopped short of entering any real data. This is where the journey starts resembling a phishing capture flow.";
  }

  if (text.includes("payment") || text.includes("billing") || text.includes("invoice")) {
    return "phishCentral reached a payment-oriented step and recorded the request without entering financial information. That kind of escalation is a strong warning sign.";
  }

  if (text.includes("permission") || text.includes("notification")) {
    return "phishCentral observed a permission or notification prompt and recorded it as part of the flow without approving access.";
  }

  return "phishCentral advanced the remote inspection one step further to understand how the visitor journey changed before any sensitive interaction occurred.";
}

function deriveStepWhyItMatters(step: InspectionStep) {
  const text = `${normalize(step.title)} ${normalize(step.action)} ${normalize(step.summary)}`;

  if (text.includes("login") || text.includes("sign in") || text.includes("credential")) {
    return "This matters because phishing campaigns often hide the credential request behind one or two reassuring screens first.";
  }

  if (text.includes("payment") || text.includes("billing") || text.includes("invoice")) {
    return "This matters because fraudulent flows often pivot from a harmless-looking page into a payment or account-recovery demand.";
  }

  if (text.includes("redirect")) {
    return "This matters because redirects often reveal the real infrastructure behind the lure, especially when the domain shifts unexpectedly.";
  }

  if (text.includes("permission") || text.includes("notification")) {
    return "This matters because scam flows frequently try to gain ongoing browser access through notification or permission prompts.";
  }

  return "This matters because each step helps phishCentral explain how the suspicious journey evolves, not just where it starts.";
}

export function ReplayJourneyTab({
  steps,
  activeStepIndex,
  autoplay,
  onPrevious,
  onNext,
  onToggleAutoplay,
  onSelectStep,
}: ReplayJourneyTabProps) {
  const activeStep = steps[activeStepIndex] ?? null;

  if (!activeStep) {
    return (
      <div className="stream-placeholder">
        TinyFish completed the inspection, but this run did not return replay steps. The verdict and findings are still available in the Overview tab.
      </div>
    );
  }

  const focus = deriveStepFocus(activeStep, activeStepIndex);
  const explanation = deriveStepExplanation(activeStep, activeStepIndex);
  const whyItMatters = deriveStepWhyItMatters(activeStep);

  return (
    <section className="panel">
      <div className="stream-header">
        <div>
          <p className="eyebrow">Replay inspection</p>
          <h2 className="section-title">Step-by-step journey</h2>
        </div>
        <p className="muted small">
          phishCentral turns the raw replay into a readable user flow instead of depending on fragile page snapshots.
        </p>
      </div>

      <div className="replay-shell">
        <div className="replay-stage replay-journey-stage">
          <div className="journey-hero">
            <div className="journey-step-number">Step {activeStepIndex + 1}</div>
            <div className={`status-badge status-${activeStep.status === "cancelled" ? "failed" : activeStep.status}`}>
              {activeStep.status}
            </div>
          </div>
          <div className="journey-focus">{focus}</div>
          <h3 className="journey-title">{activeStep.title}</h3>
          <p className="journey-body">{explanation}</p>

          <div className="journey-chip-row">
            <div className="journey-chip">
              <span>Action</span>
              <strong>{activeStep.action}</strong>
            </div>
            <div className="journey-chip">
              <span>Step goal</span>
              <strong>{focus}</strong>
            </div>
          </div>

          <div className="journey-explainer">
            <h4>Why This Matters</h4>
            <p>{whyItMatters}</p>
          </div>

          <div className="journey-explainer">
            <h4>Observed Summary</h4>
            <p>{activeStep.summary}</p>
          </div>
        </div>

        <div className="replay-sidebar">
          <div className="detail-row">
            <span>Step</span>
            <code>
              {activeStepIndex + 1} / {steps.length}
            </code>
          </div>
          <div className="detail-row">
            <span>Action</span>
            <code>{activeStep.action}</code>
          </div>
          <div className="detail-row">
            <span>Status</span>
            <code>{activeStep.status}</code>
          </div>
          {activeStep.url ? (
            <div className="detail-row">
              <span>Page URL</span>
              <code>{activeStep.url}</code>
            </div>
          ) : null}
          <div className="detail-row">
            <span>Detailed explanation</span>
            <code>{whyItMatters}</code>
          </div>
          <div className="action-row">
            <button
              className="secondary-button"
              disabled={activeStepIndex === 0}
              onClick={onPrevious}
              type="button"
            >
              Previous
            </button>
            <button
              className="secondary-button"
              disabled={activeStepIndex === steps.length - 1}
              onClick={onNext}
              type="button"
            >
              Next
            </button>
            <button
              className="secondary-button"
              onClick={onToggleAutoplay}
              type="button"
            >
              {autoplay ? "Pause autoplay" : "Start autoplay"}
            </button>
          </div>
          <div className="timeline-list">
            {steps.map((step, index) => (
              <button
                key={step.id}
                className={`timeline-item ${index === activeStepIndex ? "timeline-active" : ""}`}
                onClick={() => onSelectStep(index)}
                type="button"
              >
                <strong>{step.title}</strong>
                <span>{deriveStepFocus(step, index)}</span>
                <span>{step.summary}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
