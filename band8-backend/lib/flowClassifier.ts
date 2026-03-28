import { detectBrandDomainMismatch, extractDomain } from "@/lib/heuristics";
import type {
  FlowStepAnalysis,
  FlowStepType,
  HeuristicFindings,
  InspectionStep,
  StepRiskLevel,
  TinyFishFindings,
} from "@/lib/types";

type ClassifyFlowStepsArgs = {
  initialUrl: string;
  heuristics: HeuristicFindings;
  steps: InspectionStep[];
  tinyfishFindings: TinyFishFindings;
};

function normalizeText(value: string | null | undefined) {
  return (value ?? "").toLowerCase();
}

function includesAny(text: string, patterns: string[]) {
  return patterns.some((pattern) => text.includes(pattern));
}

function normalizeScreenshot(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  if (value.startsWith("data:image")) {
    return value;
  }

  return `data:image/png;base64,${value}`;
}

function safeExtractDomain(url: string | null | undefined) {
  if (!url) {
    return null;
  }

  try {
    return extractDomain(url);
  } catch {
    return null;
  }
}

function detectStepType(text: string, requested: Record<string, boolean>, index: number): FlowStepType {
  if (requested.requestedPayment) {
    return "payment";
  }

  if (requested.requestedOtp) {
    return "otp";
  }

  if (requested.requestedCredentials || includesAny(text, ["log in", "login", "sign in", "password"])) {
    return "login";
  }

  if (includesAny(text, ["verify", "verification", "confirm your identity"])) {
    return "verification";
  }

  if (includesAny(text, ["register", "create account", "join now"])) {
    return "registration";
  }

  if (includesAny(text, ["captcha", "i am not a robot", "prove you are human"])) {
    return "captcha";
  }

  if (includesAny(text, ["success", "verified", "completed", "all set"])) {
    return "success";
  }

  if (includesAny(text, ["error", "failed", "unavailable"])) {
    return "error";
  }

  if (index > 0 && includesAny(text, ["redirect", "continue", "next"])) {
    return "redirect";
  }

  return index === 0 ? "landing" : "unknown";
}

function scoreStepRisk(args: {
  requestedCredentials: boolean;
  requestedPayment: boolean;
  requestedOtp: boolean;
  requestedPermissions: boolean;
  requestedDownload: boolean;
  brandDomainMismatch: boolean;
  unexpectedDomainChange: boolean;
  nonHttps: boolean;
}) {
  let score = 0;

  if (args.requestedCredentials) score += 40;
  if (args.requestedPayment) score += 45;
  if (args.requestedOtp) score += 35;
  if (args.requestedPermissions) score += 16;
  if (args.requestedDownload) score += 22;
  if (args.brandDomainMismatch) score += 18;
  if (args.unexpectedDomainChange) score += 12;
  if (args.nonHttps) score += 10;

  return score;
}

function toRiskLevel(score: number): StepRiskLevel {
  if (score >= 45) {
    return "high";
  }

  if (score >= 16) {
    return "medium";
  }

  return "low";
}

export function classifyFlowSteps({
  initialUrl,
  heuristics,
  steps,
  tinyfishFindings,
}: ClassifyFlowStepsArgs): FlowStepAnalysis[] {
  const initialDomain = safeExtractDomain(initialUrl);

  return steps.map((step, index) => {
    const url = step.url ?? (index === steps.length - 1 ? tinyfishFindings.redirectChain.at(-1) ?? initialUrl : initialUrl);
    const text = normalizeText(
      [step.title, step.action, step.summary].filter(Boolean).join(" "),
    );
    const domain = safeExtractDomain(url);
    const requestedCredentials =
      includesAny(text, ["login", "log in", "sign in", "password", "username"]) ||
      (index === steps.length - 1 && tinyfishFindings.requestedCredentials);
    const requestedPayment =
      includesAny(text, ["payment", "card", "billing", "invoice", "wallet"]) ||
      (index === steps.length - 1 && tinyfishFindings.requestedPayment);
    const requestedOtp = includesAny(text, [
      "one-time passcode",
      "one time passcode",
      "otp",
      "mfa",
      "verification code",
      "security code",
    ]);
    const requestedPermissions =
      includesAny(text, ["allow notifications", "enable notifications", "browser permission", "allow access"]) ||
      (index === steps.length - 1 && tinyfishFindings.requestedPermissions);
    const requestedDownload = includesAny(text, ["download", "install", "attachment", "save file"]);
    const nonHttps = Boolean(url) && !url!.startsWith("https://");
    const brandDomainMismatch = Boolean(domain) && detectBrandDomainMismatch(text, domain!);
    const unexpectedDomainChange = Boolean(domain && initialDomain) && domain !== initialDomain;
    const score = scoreStepRisk({
      requestedCredentials,
      requestedPayment,
      requestedOtp,
      requestedPermissions,
      requestedDownload,
      brandDomainMismatch,
      unexpectedDomainChange,
      nonHttps,
    });
    const stepType = detectStepType(
      text,
      {
        requestedCredentials,
        requestedPayment,
        requestedOtp,
        requestedPermissions,
        requestedDownload,
      },
      index,
    );

    const reasons: string[] = [];

    if (requestedCredentials) {
      reasons.push("Credential request detected on this step.");
    }

    if (requestedPayment) {
      reasons.push("Payment request detected on this step.");
    }

    if (requestedOtp) {
      reasons.push("OTP or MFA code request detected on this step.");
    }

    if (requestedPermissions) {
      reasons.push("Browser permission request detected on this step.");
    }

    if (requestedDownload) {
      reasons.push("Download or install prompt detected on this step.");
    }

    if (brandDomainMismatch) {
      reasons.push("Brand-like content appears inconsistent with the destination domain.");
    }

    if (unexpectedDomainChange) {
      reasons.push("The flow moved to a different domain than the original URL.");
    }

    if (nonHttps) {
      reasons.push("The step loaded over non-HTTPS.");
    }

    if (reasons.length === 0 && heuristics.redirectCount > 0 && index > 0) {
      reasons.push("This step continues the redirected flow without adding high-risk prompts yet.");
    }

    return {
      index,
      timestamp: step.completedAt ?? step.startedAt ?? undefined,
      action: step.action,
      url,
      domain,
      pageTitle: step.title || null,
      visibleTextSummary: step.summary || null,
      screenshotBase64: normalizeScreenshot(step.screenshotUrl),
      stepType,
      riskLevel: toRiskLevel(score),
      requestedCredentials,
      requestedPayment,
      requestedOtp,
      requestedPermissions,
      requestedDownload,
      isHttps: url ? url.startsWith("https://") : undefined,
      brandDomainMismatch,
      reasons,
    };
  });
}
