import type { FlowAnalysisReport, FlowStepAnalysis, RiskVerdict } from "@/lib/types";

function overallRiskFromSteps(steps: FlowStepAnalysis[]): RiskVerdict {
  if (
    steps.some(
      (step) =>
        step.riskLevel === "high" ||
        step.requestedCredentials ||
        step.requestedPayment ||
        step.requestedOtp,
    )
  ) {
    return "High Risk";
  }

  if (steps.some((step) => step.riskLevel === "medium")) {
    return "Suspicious";
  }

  return "Safe";
}

function buildFindings(steps: FlowStepAnalysis[], firstSuspiciousStepIndex: number | null) {
  const findings: string[] = [];
  const firstStep = steps[0];

  if (firstStep) {
    findings.push(
      firstStep.riskLevel === "low"
        ? "Landing page appeared comparatively benign at first glance."
        : "The flow showed warning signs on the landing page.",
    );
  }

  if (firstSuspiciousStepIndex !== null) {
    const suspiciousStep = steps[firstSuspiciousStepIndex];
    findings.push(
      `The first suspicious step occurred at step ${firstSuspiciousStepIndex + 1} during ${suspiciousStep.stepType}.`,
    );
  }

  steps.forEach((step) => {
    if (step.requestedCredentials) {
      findings.push(`Credential request appeared at step ${step.index + 1}.`);
    }

    if (step.requestedPayment) {
      findings.push(`Payment request appeared at step ${step.index + 1}.`);
    }

    if (step.requestedOtp) {
      findings.push(`OTP or MFA prompt appeared at step ${step.index + 1}.`);
    }
  });

  return Array.from(new Set(findings));
}

function buildSummary(
  steps: FlowStepAnalysis[],
  firstSuspiciousStepIndex: number | null,
  overallRisk: RiskVerdict,
) {
  if (!steps.length) {
    return "phishCentral could not reconstruct a meaningful user journey from this inspection.";
  }

  if (firstSuspiciousStepIndex === null) {
    return "phishCentral followed the flow in a remote browser without finding a clearly suspicious step.";
  }

  const suspiciousStep = steps[firstSuspiciousStepIndex];
  const suspiciousDomain = suspiciousStep.domain ? ` on ${suspiciousStep.domain}` : "";

  if (overallRisk === "High Risk") {
    return `The flow became suspicious at step ${firstSuspiciousStepIndex + 1} when it reached a ${suspiciousStep.stepType} step${suspiciousDomain}.`;
  }

  return `The flow begins to look risky at step ${firstSuspiciousStepIndex + 1}, where phishCentral observed a ${suspiciousStep.stepType} transition${suspiciousDomain}.`;
}

export function summarizeFlow(steps: FlowStepAnalysis[]): FlowAnalysisReport {
  const firstSuspiciousStepIndex =
    steps.find((step) => step.riskLevel === "medium" || step.riskLevel === "high")?.index ?? null;
  const overallRisk = overallRiskFromSteps(steps);
  const findings = buildFindings(steps, firstSuspiciousStepIndex);

  return {
    enabled: true,
    stepCount: steps.length,
    firstSuspiciousStepIndex,
    overallRisk,
    summary: buildSummary(steps, firstSuspiciousStepIndex, overallRisk),
    findings,
    recommendation:
      overallRisk === "Safe"
        ? "Continue treating the result as advisory and avoid entering sensitive data unless you trust the destination."
        : "Avoid entering any credentials, payment details, or verification codes into this flow.",
    steps,
  };
}
