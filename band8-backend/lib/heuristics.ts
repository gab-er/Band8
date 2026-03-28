import type { HeuristicFindings, TinyFishFindings } from "@/lib/types";

const SHORTENER_HOSTS = new Set([
  "bit.ly",
  "tinyurl.com",
  "goo.gl",
  "t.co",
  "ow.ly",
  "rebrand.ly",
  "buff.ly",
  "cutt.ly",
  "is.gd",
  "tiny.one",
]);

const SUSPICIOUS_TLDS = new Set([
  "zip",
  "mov",
  "click",
  "shop",
  "top",
  "country",
  "gq",
  "xyz",
  "work",
  "support",
]);

const URGENCY_PHRASES = [
  "urgent",
  "act now",
  "immediately",
  "verify now",
  "suspended",
  "limited time",
  "final notice",
  "security alert",
  "unusual activity",
  "confirm now",
];

const SUSPICIOUS_KEYWORDS = [
  "login",
  "signin",
  "verify",
  "account",
  "wallet",
  "invoice",
  "billing",
  "secure",
  "reset-password",
  "gift",
];

const KNOWN_BRANDS: Record<string, string[]> = {
  microsoft: ["microsoft.com", "live.com", "office.com"],
  google: ["google.com", "accounts.google.com", "gmail.com"],
  paypal: ["paypal.com"],
  apple: ["apple.com", "icloud.com"],
  amazon: ["amazon.com"],
  meta: ["facebook.com", "instagram.com", "meta.com"],
  netflix: ["netflix.com"],
  bank: [],
};

const stripWww = (value: string) => value.replace(/^www\./, "").toLowerCase();

export function normalizeUrl(input: string): string {
  const trimmed = input.trim();

  if (!trimmed) {
    throw new Error("A URL is required.");
  }

  const withProtocol =
    /^https?:\/\//i.test(trimmed) || /^chrome-extension:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;

  const url = new URL(withProtocol);

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Only http and https URLs are supported.");
  }

  url.hash = "";
  return url.toString();
}

export function extractDomain(url: string): string {
  return stripWww(new URL(url).hostname);
}

export function isUrlShortener(url: string): boolean {
  return SHORTENER_HOSTS.has(extractDomain(url));
}

export function hasSuspiciousTld(url: string): boolean {
  const domain = extractDomain(url);
  const parts = domain.split(".");
  const tld = parts.at(-1) ?? "";
  return SUSPICIOUS_TLDS.has(tld);
}

export function countRedirects(redirectChain: string[] | undefined): number {
  if (!redirectChain || redirectChain.length <= 1) {
    return 0;
  }

  return redirectChain.length - 1;
}

export function detectBrandDomainMismatch(text: string, domain: string): boolean {
  const normalizedText = text.toLowerCase();
  const strippedDomain = stripWww(domain);

  return Object.entries(KNOWN_BRANDS).some(([brand, allowedDomains]) => {
    if (!normalizedText.includes(brand)) {
      return false;
    }

    if (allowedDomains.length === 0) {
      return !strippedDomain.includes(brand);
    }

    return !allowedDomains.some((allowedDomain) =>
      strippedDomain.endsWith(stripWww(allowedDomain)),
    );
  });
}

export function detectUrgencyLanguage(text: string): string[] {
  const normalizedText = text.toLowerCase();
  return URGENCY_PHRASES.filter((phrase) => normalizedText.includes(phrase));
}

export function computeInitialRiskScore(signals: Omit<HeuristicFindings, "initialRiskScore">): number {
  let score = 0;

  if (signals.isShortener) score += 12;
  if (signals.hasSuspiciousTld) score += 12;
  if (signals.hasLoginForm) score += 10;
  if (signals.hasPaymentPrompt) score += 14;
  if (signals.redirectCount >= 3) score += 14;
  else if (signals.redirectCount > 0) score += 6;
  if (signals.brandDomainMismatch) score += 22;
  if (signals.excessiveSubdomains) score += 8;
  if (signals.urgencyLanguage) score += 12;
  if (signals.suspiciousPermissions) score += 10;
  score += Math.min(signals.suspiciousKeywords.length * 4, 12);

  return Math.min(score, 100);
}

export function analyzeUrlHeuristics(url: string, visibleText = ""): HeuristicFindings {
  const normalizedUrl = normalizeUrl(url);
  const parsed = new URL(normalizedUrl);
  const domain = extractDomain(normalizedUrl);
  const urlText = `${parsed.hostname}${parsed.pathname}${parsed.search}`.toLowerCase();
  const suspiciousKeywords = SUSPICIOUS_KEYWORDS.filter((keyword) =>
    urlText.includes(keyword),
  );
  const urgencyMatches = detectUrgencyLanguage(visibleText);
  const baseSignals = {
    isShortener: isUrlShortener(normalizedUrl),
    hasSuspiciousTld: hasSuspiciousTld(normalizedUrl),
    hasLoginForm: suspiciousKeywords.some((keyword) =>
      ["login", "signin", "verify", "account", "reset-password"].includes(keyword),
    ),
    hasPaymentPrompt: suspiciousKeywords.some((keyword) =>
      ["wallet", "invoice", "billing", "gift"].includes(keyword),
    ),
    redirectCount: 0,
    brandDomainMismatch: detectBrandDomainMismatch(visibleText || urlText, domain),
    excessiveSubdomains: domain.split(".").length >= 4,
    urgencyLanguage: urgencyMatches.length > 0,
    suspiciousPermissions:
      visibleText.toLowerCase().includes("allow notifications") ||
      visibleText.toLowerCase().includes("enable notifications"),
    suspiciousKeywords,
    extractedDomain: domain,
  };

  return {
    ...baseSignals,
    initialRiskScore: computeInitialRiskScore(baseSignals),
  };
}

export function mergeHeuristicsWithTinyFish(
  heuristics: HeuristicFindings,
  tinyfishFindings: TinyFishFindings,
): HeuristicFindings {
  const visibleText = tinyfishFindings.visibleTextSummary;
  const mergedSignals = {
    ...heuristics,
    hasLoginForm: heuristics.hasLoginForm || tinyfishFindings.hasLoginForm || tinyfishFindings.requestedCredentials,
    hasPaymentPrompt:
      heuristics.hasPaymentPrompt ||
      tinyfishFindings.hasPaymentPrompt ||
      tinyfishFindings.requestedPayment,
    redirectCount: countRedirects(tinyfishFindings.redirectChain),
    brandDomainMismatch:
      heuristics.brandDomainMismatch ||
      detectBrandDomainMismatch(visibleText, heuristics.extractedDomain),
    urgencyLanguage:
      heuristics.urgencyLanguage ||
      detectUrgencyLanguage(visibleText).length > 0 ||
      tinyfishFindings.urgentLanguageIndicators.length > 0,
    suspiciousPermissions:
      heuristics.suspiciousPermissions ||
      tinyfishFindings.requestedPermissions ||
      tinyfishFindings.suspiciousPermissionPrompts.length > 0,
    suspiciousKeywords: Array.from(
      new Set([
        ...heuristics.suspiciousKeywords,
        ...SUSPICIOUS_KEYWORDS.filter((keyword) =>
          visibleText.toLowerCase().includes(keyword),
        ),
      ]),
    ),
  };

  return {
    ...mergedSignals,
    initialRiskScore: computeInitialRiskScore(mergedSignals),
  };
}
