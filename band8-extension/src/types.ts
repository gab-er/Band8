export type InspectionStatus = "queued" | "running" | "completed" | "failed";

export type RiskVerdict = "Safe" | "Suspicious" | "High Risk";

export type ConfidenceLevel = "Low" | "Medium" | "High";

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

export type InspectionJobResponse = {
  jobId: string;
  status: InspectionStatus;
  streamingUrl: string | null;
  report: InspectionReport | null;
  error: string | null;
};

export type CreateInspectionResponse = {
  jobId: string;
  status: InspectionStatus;
};

export type StoredInspectionSession = {
  jobId: string;
  url: string;
  status: InspectionStatus;
  updatedAt: string;
};
