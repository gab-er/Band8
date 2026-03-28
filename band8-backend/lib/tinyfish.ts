import { DEFAULT_TINYFISH_FINDINGS, type HeuristicFindings, type TinyFishFindings, type TinyFishRunResult, type TinyFishRunState } from "@/lib/types";

const POLL_INTERVAL_MS = 1_500;
const MAX_POLL_DURATION_MS = 5 * 60 * 1000;
const DEFAULT_TINYFISH_API_BASE_URL = "https://agent.tinyfish.ai";

type TinyFishProgress = {
  state: TinyFishRunState;
  streamingUrl: string | null;
  runId: string;
};

type InspectArgs = {
  jobId: string;
  url: string;
  heuristics: HeuristicFindings;
  onProgress?: (progress: TinyFishProgress) => void;
};

const READ_ONLY_GOAL =
  [
    "Open this URL in a remote browser in read-only mode.",
    "Observe redirects and the final destination URL.",
    "Identify whether the page requests credentials, payments, downloads, or browser permissions.",
    "Summarize visible page content and suspicious signals.",
    "Do not enter credentials, do not submit forms, do not download anything, do not approve browser permissions, do not perform purchases or payments, and stop if sensitive information is requested.",
    "Respond with JSON only using this shape:",
    JSON.stringify(
      {
        finalUrl: "string | null",
        pageTitle: "string",
        visibleTextSummary: "string",
        requestedCredentials: false,
        requestedPayment: false,
        requestedPermissions: false,
        hasLoginForm: false,
        hasPaymentPrompt: false,
        redirectChain: ["string"],
        urgentLanguageIndicators: ["string"],
        suspiciousPermissionPrompts: ["string"],
      },
      null,
      2,
    ),
  ].join(" ");

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getPublicBaseUrl() {
  return process.env.BAND8_PUBLIC_BASE_URL || "http://localhost:3000";
}

function getTinyFishApiBaseUrl() {
  return (process.env.TINYFISH_API_BASE_URL || DEFAULT_TINYFISH_API_BASE_URL).replace(
    /\/$/,
    "",
  );
}

function normalizeState(rawState: unknown): TinyFishRunState {
  if (typeof rawState !== "string") {
    return "running";
  }

  const normalized = rawState.toLowerCase();

  if (
    normalized === "pending" ||
    normalized === "running" ||
    normalized === "completed" ||
    normalized === "failed" ||
    normalized === "cancelled"
  ) {
    return normalized;
  }

  return "running";
}

function extractString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function extractBoolean(value: unknown): boolean {
  return value === true;
}

function extractStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
}

function flattenTinyFishError(error: unknown): string | null {
  if (!error) {
    return null;
  }

  if (typeof error === "string") {
    return error;
  }

  if (typeof error === "object" && error) {
    const message = (error as { message?: unknown }).message;
    return typeof message === "string" ? message : JSON.stringify(error);
  }

  return null;
}

function summarizeStepActions(steps: unknown): string {
  if (!Array.isArray(steps)) {
    return "";
  }

  return steps
    .flatMap((step) => {
      if (!step || typeof step !== "object") {
        return [];
      }

      const action = (step as { action?: unknown }).action;
      return typeof action === "string" ? [action] : [];
    })
    .slice(0, 5)
    .join(" ");
}

function parseResultObject(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value) {
    return value as Record<string, unknown>;
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return typeof parsed === "object" && parsed ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }

  return null;
}

function normalizeTinyFishAutomationResult(
  rawResult: unknown,
  steps: unknown,
  url: string,
  heuristics: HeuristicFindings,
): { finalUrl: string | null; findings: TinyFishFindings } {
  const parsedResult = parseResultObject(rawResult);
  const stepSummary = summarizeStepActions(steps);
  const fallbackFindings = buildMockFindings(url, heuristics);

  if (!parsedResult) {
    return {
      finalUrl: fallbackFindings.redirectChain.at(-1) ?? url,
      findings: {
        ...fallbackFindings,
        visibleTextSummary: stepSummary || fallbackFindings.visibleTextSummary,
      },
    };
  }

  const finalUrl =
    extractString(parsedResult.finalUrl) ||
    extractString(parsedResult.final_url) ||
    fallbackFindings.redirectChain.at(-1) ||
    url;

  const pageTitle =
    extractString(parsedResult.pageTitle) ||
    extractString(parsedResult.page_title) ||
    fallbackFindings.pageTitle;

  const visibleTextSummary =
    extractString(parsedResult.visibleTextSummary) ||
    extractString(parsedResult.visible_text_summary) ||
    extractString(parsedResult.summary) ||
    stepSummary ||
    fallbackFindings.visibleTextSummary;

  const requestedCredentials =
    extractBoolean(parsedResult.requestedCredentials) ||
    extractBoolean(parsedResult.requested_credentials) ||
    fallbackFindings.requestedCredentials;

  const requestedPayment =
    extractBoolean(parsedResult.requestedPayment) ||
    extractBoolean(parsedResult.requested_payment) ||
    fallbackFindings.requestedPayment;

  const requestedPermissions =
    extractBoolean(parsedResult.requestedPermissions) ||
    extractBoolean(parsedResult.requested_permissions) ||
    fallbackFindings.requestedPermissions;

  const hasLoginForm =
    extractBoolean(parsedResult.hasLoginForm) ||
    extractBoolean(parsedResult.has_login_form) ||
    requestedCredentials ||
    fallbackFindings.hasLoginForm;

  const hasPaymentPrompt =
    extractBoolean(parsedResult.hasPaymentPrompt) ||
    extractBoolean(parsedResult.has_payment_prompt) ||
    requestedPayment ||
    fallbackFindings.hasPaymentPrompt;

  const redirectChain =
    extractStringArray(parsedResult.redirectChain).length > 0
      ? extractStringArray(parsedResult.redirectChain)
      : extractStringArray(parsedResult.redirect_chain).length > 0
        ? extractStringArray(parsedResult.redirect_chain)
        : [url, finalUrl].filter((item, index, array): item is string =>
            Boolean(item) && array.indexOf(item) === index,
          );

  const urgentLanguageIndicators =
    extractStringArray(parsedResult.urgentLanguageIndicators).length > 0
      ? extractStringArray(parsedResult.urgentLanguageIndicators)
      : extractStringArray(parsedResult.urgent_language_indicators);

  const suspiciousPermissionPrompts =
    extractStringArray(parsedResult.suspiciousPermissionPrompts).length > 0
      ? extractStringArray(parsedResult.suspiciousPermissionPrompts)
      : extractStringArray(parsedResult.suspicious_permission_prompts);

  return {
    finalUrl,
    findings: {
      pageTitle,
      visibleTextSummary,
      requestedCredentials,
      requestedPayment,
      requestedPermissions,
      hasLoginForm,
      hasPaymentPrompt,
      redirectChain,
      urgentLanguageIndicators,
      suspiciousPermissionPrompts,
    },
  };
}

function buildMockFindings(url: string, heuristics: HeuristicFindings): TinyFishFindings {
  const parsed = new URL(url);
  const hostAndPath = `${parsed.hostname}${parsed.pathname}${parsed.search}`.toLowerCase();
  const requestedCredentials =
    heuristics.hasLoginForm ||
    hostAndPath.includes("login") ||
    hostAndPath.includes("verify") ||
    hostAndPath.includes("signin");
  const requestedPayment =
    heuristics.hasPaymentPrompt ||
    hostAndPath.includes("billing") ||
    hostAndPath.includes("invoice") ||
    hostAndPath.includes("wallet");
  const requestedPermissions =
    hostAndPath.includes("notification") ||
    hostAndPath.includes("permission") ||
    hostAndPath.includes("allow");

  const visibleSignals = [
    requestedCredentials ? "The page prominently asks the visitor to sign in or verify an account." : "",
    requestedPayment ? "The page references payment, invoices, billing, or account recovery charges." : "",
    requestedPermissions ? "The page nudges the visitor to allow browser notifications or other permissions." : "",
    heuristics.isShortener ? "The initial URL uses a shortening service that hides the destination." : "",
    heuristics.brandDomainMismatch
      ? "Brand-like language appears inconsistent with the actual domain."
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  return {
    pageTitle: requestedCredentials
      ? "Sign in to continue"
      : requestedPayment
        ? "Confirm your payment details"
        : "Landing page",
    visibleTextSummary:
      visibleSignals ||
      "A generic marketing or landing page was observed with no obvious credential or payment requests.",
    requestedCredentials,
    requestedPayment,
    requestedPermissions,
    hasLoginForm: requestedCredentials,
    hasPaymentPrompt: requestedPayment,
    redirectChain: heuristics.isShortener ? [url, url.replace(parsed.hostname, "resolved.example")] : [url],
    urgentLanguageIndicators:
      heuristics.urgencyLanguage || hostAndPath.includes("urgent")
        ? ["urgent"]
        : [],
    suspiciousPermissionPrompts: requestedPermissions ? ["notification request"] : [],
  };
}

async function startRealTinyFishRun(url: string): Promise<TinyFishProgress> {
  const baseUrl = getTinyFishApiBaseUrl();
  const apiKey = process.env.TINYFISH_API_KEY;

  if (!apiKey) {
    throw new Error("TinyFish API key is not configured.");
  }

  const response = await fetch(`${baseUrl}/v1/automation/run-async`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": apiKey,
    },
    body: JSON.stringify({
      url,
      goal: READ_ONLY_GOAL,
      browser_profile: "stealth",
      api_integration: "band8",
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`TinyFish async run creation failed with ${response.status}.`);
  }

  const data = (await response.json()) as Record<string, unknown>;
  const runId = extractString(data.run_id) || extractString(data.runId) || "";

  if (!runId) {
    throw new Error("TinyFish did not return a run identifier.");
  }

  return {
    runId,
    state: "pending",
    streamingUrl: null,
  };
}

async function getRealTinyFishRun(
  runId: string,
  url: string,
  heuristics: HeuristicFindings,
): Promise<TinyFishRunResult> {
  const baseUrl = getTinyFishApiBaseUrl();
  const apiKey = process.env.TINYFISH_API_KEY;

  if (!apiKey) {
    throw new Error("TinyFish API key is not configured.");
  }

  const response = await fetch(`${baseUrl}/v1/runs/${runId}`, {
    headers: {
      "X-API-Key": apiKey,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`TinyFish status lookup failed with ${response.status}.`);
  }

  const data = (await response.json()) as Record<string, unknown>;
  const normalizedState = normalizeState(data.status ?? data.state ?? "running");
  const normalizedResult = normalizeTinyFishAutomationResult(
    data.result,
    data.steps,
    url,
    heuristics,
  );

  return {
    runId,
    state: normalizedState,
    streamingUrl:
      extractString(data.streaming_url) || extractString(data.streamingUrl) || null,
    finalUrl: normalizedResult.finalUrl,
    findings: normalizedResult.findings,
    error: flattenTinyFishError(data.error),
  };
}

async function inspectWithMockTinyFish({
  jobId,
  url,
  heuristics,
  onProgress,
}: InspectArgs): Promise<TinyFishRunResult> {
  const runId = `mock-${jobId}`;
  const streamingUrl = `${getPublicBaseUrl().replace(/\/$/, "")}/api/stream/${jobId}`;

  onProgress?.({
    runId,
    state: "running",
    streamingUrl,
  });

  await sleep(POLL_INTERVAL_MS);
  await sleep(POLL_INTERVAL_MS);

  const findings = buildMockFindings(url, heuristics);

  return {
    runId,
    state: "completed",
    streamingUrl,
    finalUrl: findings.redirectChain.at(-1) ?? url,
    findings,
  };
}

export async function inspectWithTinyFish(args: InspectArgs): Promise<TinyFishRunResult> {
  if (!process.env.TINYFISH_API_KEY) {
    return inspectWithMockTinyFish(args);
  }

  const startedRun = await startRealTinyFishRun(args.url);

  args.onProgress?.(startedRun);

  let latestResult: TinyFishRunResult = {
    runId: startedRun.runId,
    state: startedRun.state,
    streamingUrl: startedRun.streamingUrl,
    finalUrl: null,
    findings: DEFAULT_TINYFISH_FINDINGS,
  };

  const deadline = Date.now() + MAX_POLL_DURATION_MS;
  let isFirstPoll = true;

  while (Date.now() < deadline) {
    if (!isFirstPoll || startedRun.state === "pending") {
      await sleep(POLL_INTERVAL_MS);
    }

    isFirstPoll = false;

    latestResult = await getRealTinyFishRun(startedRun.runId, args.url, args.heuristics);

    args.onProgress?.({
      runId: latestResult.runId,
      state: latestResult.state,
      streamingUrl: latestResult.streamingUrl,
    });

    if (
      latestResult.state === "completed" ||
      latestResult.state === "failed" ||
      latestResult.state === "cancelled"
      ) {
      return latestResult;
    }
  }

  return {
    ...latestResult,
    state: "failed",
    error:
      latestResult.error ??
      `TinyFish inspection timed out after ${Math.floor(MAX_POLL_DURATION_MS / 1000)} seconds.`,
  };
}
