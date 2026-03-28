export type InspectionStatus = "queued" | "running" | "completed" | "failed";

export type TinyFishRunState =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export type RiskVerdict = "Safe" | "Suspicious" | "High Risk";

export type ConfidenceLevel = "Low" | "Medium" | "High";

export type InspectionStepStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export type HeuristicFindings = {
  isShortener: boolean;
  hasSuspiciousTld: boolean;
  hasLoginForm: boolean;
  hasPaymentPrompt: boolean;
  redirectCount: number;
  brandDomainMismatch: boolean;
  excessiveSubdomains: boolean;
  urgencyLanguage: boolean;
  suspiciousPermissions: boolean;
  suspiciousKeywords: string[];
  extractedDomain: string;
  initialRiskScore: number;
};

export type TinyFishFindings = {
  pageTitle: string;
  visibleTextSummary: string;
  requestedCredentials: boolean;
  requestedPayment: boolean;
  requestedPermissions: boolean;
  hasLoginForm: boolean;
  hasPaymentPrompt: boolean;
  redirectChain: string[];
  urgentLanguageIndicators: string[];
  suspiciousPermissionPrompts: string[];
};

export type InspectionStep = {
  id: string;
  index: number;
  title: string;
  action: string;
  status: InspectionStepStatus;
  url: string | null;
  screenshotUrl: string | null;
  startedAt: string | null;
  completedAt: string | null;
  summary: string;
};

export type InspectionReport = {
  inputUrl: string;
  normalizedUrl: string;
  finalUrl: string | null;
  verdict: RiskVerdict;
  confidence: ConfidenceLevel;
  summary: string;
  reasons: string[];
  heuristics: HeuristicFindings;
  tinyfishFindings: TinyFishFindings;
  timestamp: string;
};

export type InspectionJob = {
  jobId: string;
  inputUrl: string;
  normalizedUrl: string;
  finalUrl: string | null;
  status: InspectionStatus;
  streamingUrl: string | null;
  steps: InspectionStep[];
  reported: boolean;
  createdAt: string;
  updatedAt: string;
  error: string | null;
  report: InspectionReport | null;
  tinyfishRunId: string | null;
  tinyfishState: TinyFishRunState | null;
};

export type TinyFishRunResult = {
  runId: string;
  state: TinyFishRunState;
  streamingUrl: string | null;
  finalUrl: string | null;
  findings: TinyFishFindings;
  steps: InspectionStep[];
  error?: string | null;
};

export type SynthesizedExplanation = {
  verdict: RiskVerdict;
  confidence: ConfidenceLevel;
  summary: string;
  reasons: string[];
};

export const DEFAULT_TINYFISH_FINDINGS: TinyFishFindings = {
  pageTitle: "",
  visibleTextSummary: "",
  requestedCredentials: false,
  requestedPayment: false,
  requestedPermissions: false,
  hasLoginForm: false,
  hasPaymentPrompt: false,
  redirectChain: [],
  urgentLanguageIndicators: [],
  suspiciousPermissionPrompts: [],
};

export type SecurityReport = {
  jobId: string;
  inputUrl: string;
  normalizedUrl: string;
  finalUrl?: string | null;
  verdict: RiskVerdict;
  confidence: ConfidenceLevel;
  summary: string;
  reasons: string[];
  checkedAt: string;
  heuristics: Record<string, unknown>;
  tinyfishFindings: Record<string, unknown>;
  steps: InspectionStep[];
  stepCount: number;
};
