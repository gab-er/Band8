import {
  DEFAULT_TINYFISH_FINDINGS,
  type HeuristicFindings,
  type InspectionStep,
  type InspectionStepStatus,
  type SupportedCountry,
  type TinyFishFindings,
  type TinyFishRunResult,
  type TinyFishRunState,
} from "@/lib/types";

const POLL_INTERVAL_MS = 1_500;
const MAX_RUN_DURATION_MS = 5 * 60 * 1000;
const DEFAULT_TINYFISH_API_BASE_URL = "https://agent.tinyfish.ai";
const MAX_DEBUG_PREVIEW_LENGTH = 240;

type TinyFishProgress = {
  state: TinyFishRunState;
  streamingUrl: string | null;
  runId: string;
  steps?: InspectionStep[];
};

type InspectArgs = {
  jobId: string;
  url: string;
  heuristics: HeuristicFindings;
  countryCode?: SupportedCountry;
  useStealth?: boolean;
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

function isTinyFishDebugEnabled() {
  return process.env.TINYFISH_DEBUG_LOGS === "true" || process.env.NODE_ENV !== "production";
}

function previewDebugValue(value: unknown): unknown {
  if (typeof value === "string") {
    return value.length > MAX_DEBUG_PREVIEW_LENGTH
      ? `${value.slice(0, MAX_DEBUG_PREVIEW_LENGTH)}...`
      : value;
  }

  if (Array.isArray(value)) {
    return value.slice(0, 6).map((item) => previewDebugValue(item));
  }

  if (typeof value === "object" && value) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .slice(0, 12)
        .map(([key, entryValue]) => [key, previewDebugValue(entryValue)]),
    );
  }

  return value;
}

function logTinyFishDebug(message: string, payload?: Record<string, unknown>) {
  if (!isTinyFishDebugEnabled()) {
    return;
  }

  if (payload) {
    console.info(`[Band8][TinyFish] ${message}`, previewDebugValue(payload));
    return;
  }

  console.info(`[Band8][TinyFish] ${message}`);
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

function escapeSvgText(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function buildMockScreenshot(title: string, summary: string, status: InspectionStepStatus) {
  const tone =
    status === "completed" ? "#0e8b72" : status === "failed" ? "#bc4738" : "#d77d1f";
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="760" viewBox="0 0 1200 760">
  <defs>
    <linearGradient id="bg" x1="0%" x2="100%" y1="0%" y2="100%">
      <stop offset="0%" stop-color="#0b1320" />
      <stop offset="100%" stop-color="#172238" />
    </linearGradient>
  </defs>
  <rect width="1200" height="760" rx="32" fill="url(#bg)" />
  <rect x="48" y="44" width="1104" height="74" rx="24" fill="#24324a" />
  <rect x="82" y="67" width="660" height="28" rx="14" fill="#314260" />
  <rect x="70" y="170" width="360" height="34" rx="17" fill="${tone}" opacity="0.24" />
  <text x="70" y="245" fill="#f4f7fb" font-family="Segoe UI, sans-serif" font-size="44" font-weight="700">${escapeSvgText(title)}</text>
  <text x="70" y="310" fill="#b5c3d8" font-family="Segoe UI, sans-serif" font-size="28">${escapeSvgText(summary)}</text>
  <rect x="70" y="364" width="1060" height="290" rx="28" fill="#111a2a" stroke="#2f415f" />
  <text x="94" y="420" fill="#7dddc5" font-family="Segoe UI, sans-serif" font-size="24">Band8 inspected this link safely in a remote browser</text>
  <text x="94" y="474" fill="#c0cede" font-family="Segoe UI, sans-serif" font-size="22">Replay placeholder generated for MVP timeline support.</text>
</svg>`;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function normalizeStepStatus(rawStatus: unknown): InspectionStepStatus {
  if (typeof rawStatus !== "string") {
    return "completed";
  }

  const normalized = rawStatus.toLowerCase();

  if (
    normalized === "pending" ||
    normalized === "running" ||
    normalized === "completed" ||
    normalized === "failed" ||
    normalized === "cancelled"
  ) {
    return normalized;
  }

  return "completed";
}

function parseTinyFishSteps(rawSteps: unknown): InspectionStep[] {
  if (!Array.isArray(rawSteps)) {
    return [];
  }

  return rawSteps.map((rawStep, index) => {
    const step = typeof rawStep === "object" && rawStep ? (rawStep as Record<string, unknown>) : {};
    const title =
      extractString(step.title) ||
      extractString(step.name) ||
      extractString(step.action) ||
      `Inspection step ${index + 1}`;
    const action = extractString(step.action) || title;
    const status = normalizeStepStatus(step.status);
    const summary =
      extractString(step.summary) ||
      extractString(step.description) ||
      extractString(step.observation) ||
      action;
    const screenshotUrl =
      extractString(step.screenshot_url) ||
      extractString(step.screenshotUrl) ||
      extractString(step.image_url) ||
      extractString(step.imageUrl) ||
      extractString(step.snapshot_url) ||
      extractString(step.snapshotUrl) ||
      null;

    return {
      id: extractString(step.id) || `step-${index + 1}`,
      index,
      title,
      action,
      status,
      url: extractString(step.url) || extractString(step.page_url) || extractString(step.pageUrl),
      screenshotUrl,
      startedAt:
        extractString(step.started_at) ||
        extractString(step.startedAt) ||
        extractString(step.created_at) ||
        null,
      completedAt:
        extractString(step.completed_at) ||
        extractString(step.completedAt) ||
        extractString(step.finished_at) ||
        null,
      summary,
    };
  });
}

function mergeSteps(primary: InspectionStep[], secondary: InspectionStep[]) {
  if (primary.length === 0) {
    return secondary;
  }

  if (secondary.length === 0) {
    return primary;
  }

  const merged = new Map<string, InspectionStep>();

  [...secondary, ...primary].forEach((step, index) => {
    merged.set(step.id || `${step.index}-${index}`, step);
  });

  return Array.from(merged.values()).sort((left, right) => left.index - right.index);
}

type TinyFishSSEEvent = Record<string, unknown>;

function extractEventRunId(event: TinyFishSSEEvent) {
  return extractString(event.runId) || extractString(event.run_id);
}

function extractEventStreamingUrl(event: TinyFishSSEEvent) {
  return extractString(event.streamingUrl) || extractString(event.streaming_url);
}

function extractEventPageUrl(event: TinyFishSSEEvent) {
  return (
    extractString(event.pageUrl) ||
    extractString(event.page_url) ||
    extractString(event.currentUrl) ||
    extractString(event.current_url) ||
    extractString(event.url)
  );
}

function extractEventScreenshotUrl(event: TinyFishSSEEvent) {
  return (
    extractString(event.screenshotUrl) ||
    extractString(event.screenshot_url) ||
    extractString(event.imageUrl) ||
    extractString(event.image_url) ||
    extractString(event.snapshotUrl) ||
    extractString(event.snapshot_url)
  );
}

function appendProgressStep(
  steps: InspectionStep[],
  event: TinyFishSSEEvent,
  fallbackUrl: string,
): InspectionStep[] {
  const action =
    extractString(event.purpose) ||
    extractString(event.action) ||
    extractString(event.message) ||
    "Inspecting page";
  const title =
    extractString(event.title) ||
    extractString(event.name) ||
    extractString(event.pageTitle) ||
    extractString(event.page_title) ||
    action;
  const summary =
    extractString(event.summary) ||
    extractString(event.description) ||
    extractString(event.observation) ||
    action;

  return [
    ...steps,
    {
      id:
        extractString(event.stepId) ||
        extractString(event.step_id) ||
        `sse-step-${steps.length + 1}`,
      index: steps.length,
      title,
      action,
      status: "completed",
      url: extractEventPageUrl(event) || fallbackUrl,
      screenshotUrl: extractEventScreenshotUrl(event),
      startedAt:
        extractString(event.timestamp) ||
        extractString(event.startedAt) ||
        extractString(event.started_at) ||
        null,
      completedAt:
        extractString(event.timestamp) ||
        extractString(event.completedAt) ||
        extractString(event.completed_at) ||
        null,
      summary,
    },
  ];
}

function finalizeLatestStep(
  steps: InspectionStep[],
  status: InspectionStepStatus,
  completedAt: string | null,
) {
  if (steps.length === 0) {
    return steps;
  }

  const copy = [...steps];
  const last = copy[copy.length - 1];
  copy[copy.length - 1] = {
    ...last,
    status,
    completedAt: completedAt ?? last.completedAt,
  };
  return copy;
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
  steps: InspectionStep[],
  url: string,
  heuristics: HeuristicFindings,
): { finalUrl: string | null; findings: TinyFishFindings } {
  const parsedResult = parseResultObject(rawResult);
  const stepSummary = summarizeStepActions(steps.map((step) => ({ action: step.action })));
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

function buildMockSteps(
  url: string,
  findings: TinyFishFindings,
  state: TinyFishRunState = "completed",
): InspectionStep[] {
  const finalUrl = findings.redirectChain.at(-1) ?? url;
  const summaries = [
    {
      title: "Open suspicious link",
      action: "Launch TinyFish remote browser",
      summary: `Band8 opened ${url} in a read-only TinyFish session.`,
      url,
      status: "completed" as InspectionStepStatus,
    },
    {
      title: "Observe destination",
      action: "Track redirects and final destination",
      summary: `TinyFish observed the final destination ${finalUrl}.`,
      url: finalUrl,
      status: "completed" as InspectionStepStatus,
    },
    {
      title: "Review visible content",
      action: "Summarize on-page prompts and risks",
      summary: findings.visibleTextSummary,
      url: finalUrl,
      status: state === "failed" ? ("failed" as InspectionStepStatus) : ("completed" as InspectionStepStatus),
    },
  ];

  return summaries.map((step, index) => ({
    id: `mock-step-${index + 1}`,
    index,
    title: step.title,
    action: step.action,
    status: step.status,
    url: step.url,
    screenshotUrl: buildMockScreenshot(step.title, step.summary, step.status),
    startedAt: null,
    completedAt: null,
    summary: step.summary,
  }));
}

async function consumeSSEStream(
  response: Response,
  url: string,
  onProgress?: (progress: TinyFishProgress) => void,
) {
  logTinyFishDebug("Opened TinyFish SSE stream", {
    url,
    status: response.status,
    contentType: response.headers.get("content-type"),
  });

  if (!response.body) {
    throw new Error("TinyFish SSE response did not include a body stream.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let runId = "";
  let state: TinyFishRunState = "pending";
  let streamingUrl: string | null = null;
  let steps: InspectionStep[] = [];
  let resultPayload: unknown = null;
  let error: string | null = null;

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const messages = buffer.split("\n\n");
    buffer = messages.pop() ?? "";

    for (const message of messages) {
      const lines = message.split("\n").map((line) => line.trim());
      const eventName =
        lines.find((line) => line.startsWith("event:"))?.slice("event:".length).trim() || "";
      const dataPayload = lines
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice("data:".length).trim())
        .join("\n");

      if (!dataPayload) {
        continue;
      }

      let event: TinyFishSSEEvent;

      try {
        event = JSON.parse(dataPayload) as TinyFishSSEEvent;
      } catch {
        continue;
      }

      const eventType = (
        extractString(event.type) ||
        extractString(event.event) ||
        eventName
      ).toUpperCase();
      const extractedScreenshotUrl = extractEventScreenshotUrl(event);
      const extractedPageUrl = extractEventPageUrl(event);

      runId = extractEventRunId(event) || runId;
      streamingUrl = extractEventStreamingUrl(event) || streamingUrl;

      if (eventType === "STARTED") {
        state = "running";
      } else if (eventType === "STREAMING_URL") {
        state = "running";
      } else if (eventType === "PROGRESS") {
        state = "running";
        steps = appendProgressStep(steps, event, url);
      } else if (eventType === "COMPLETE") {
        state = normalizeState(event.status ?? "completed");
        steps = finalizeLatestStep(
          steps,
          state === "failed" || state === "cancelled" ? state : "completed",
          extractString(event.timestamp),
        );
        resultPayload = event.resultJson ?? event.result ?? null;
        error = flattenTinyFishError(event.error);
      } else if (eventType === "HEARTBEAT") {
        continue;
      }

      logTinyFishDebug("Received TinyFish SSE event", {
        eventType,
        runId,
        state,
        streamingUrlPresent: Boolean(streamingUrl),
        pageUrl: extractedPageUrl,
        screenshotUrl: extractedScreenshotUrl,
        screenshotPresent: Boolean(extractedScreenshotUrl),
        stepCount: steps.length,
        eventKeys: Object.keys(event),
        rawEvent: event,
      });

      onProgress?.({
        runId,
        state,
        streamingUrl,
        steps,
      });
    }
  }

  return {
    runId,
    state,
    streamingUrl,
    steps,
    resultPayload,
    error,
  };
}

async function startRealTinyFishStream(
  url: string,
  countryCode: SupportedCountry | undefined,
  useStealth: boolean | undefined,
  signal: AbortSignal,
  onProgress?: (progress: TinyFishProgress) => void,
) {
  const baseUrl = getTinyFishApiBaseUrl();
  const apiKey = process.env.TINYFISH_API_KEY;

  if (!apiKey) {
    throw new Error("TinyFish API key is not configured.");
  }

  const response = await fetch(`${baseUrl}/v1/automation/run-sse`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": apiKey,
      Accept: "text/event-stream",
    },
    body: JSON.stringify({
      url,
      goal: READ_ONLY_GOAL,
      browser_profile: useStealth === false ? undefined : "stealth",
      proxy_config: countryCode
        ? {
            enabled: true,
            country_code: countryCode,
          }
        : undefined,
      api_integration: "band8",
    }),
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    throw new Error(`TinyFish SSE run creation failed with ${response.status}.`);
  }

  return consumeSSEStream(response, url, onProgress);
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
  const steps = parseTinyFishSteps(data.steps);
  const screenshotCount = steps.filter((step) => Boolean(step.screenshotUrl)).length;
  const normalizedResult = normalizeTinyFishAutomationResult(
    data.result,
    steps,
    url,
    heuristics,
  );

  logTinyFishDebug("Fetched TinyFish run details", {
    runId,
    normalizedState,
    streamingUrl:
      extractString(data.streaming_url) || extractString(data.streamingUrl) || null,
    stepCount: steps.length,
    screenshotCount,
    resultKeys:
      typeof data.result === "object" && data.result
        ? Object.keys(data.result as Record<string, unknown>)
        : typeof data.result === "string"
          ? ["<string-result>"]
          : [],
    topLevelKeys: Object.keys(data),
    rawStepsPreview: Array.isArray(data.steps)
      ? data.steps.slice(0, 3).map((step) => previewDebugValue(step))
      : [],
  });

  return {
    runId,
    state: normalizedState,
    streamingUrl:
      extractString(data.streaming_url) || extractString(data.streamingUrl) || null,
    finalUrl: normalizedResult.finalUrl,
    findings: normalizedResult.findings,
    steps,
    error: flattenTinyFishError(data.error),
  };
}

async function inspectWithMockTinyFish({
  jobId,
  url,
  heuristics,
  countryCode,
  onProgress,
}: InspectArgs): Promise<TinyFishRunResult> {
  const runId = `mock-${countryCode ?? "single"}-${jobId}`;
  const streamingUrl = `${getPublicBaseUrl().replace(/\/$/, "")}/api/stream/${jobId}`;

  onProgress?.({
    runId,
    state: "running",
    streamingUrl,
  });

  await sleep(POLL_INTERVAL_MS);
  await sleep(POLL_INTERVAL_MS);

  const findings = buildMockFindings(url, heuristics);
  const steps = buildMockSteps(url, findings);

  return {
    runId,
    state: "completed",
    streamingUrl,
    finalUrl: findings.redirectChain.at(-1) ?? url,
    findings,
    steps,
  };
}

export async function inspectWithTinyFish(args: InspectArgs): Promise<TinyFishRunResult> {
  if (!process.env.TINYFISH_API_KEY) {
    return inspectWithMockTinyFish(args);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), MAX_RUN_DURATION_MS);

  try {
    const streamed = await startRealTinyFishStream(
      args.url,
      args.countryCode,
      args.useStealth,
      controller.signal,
      args.onProgress,
    );

    let finalResult: TinyFishRunResult = {
      runId: streamed.runId,
      state: streamed.state,
      streamingUrl: streamed.streamingUrl,
      finalUrl: null,
      findings: DEFAULT_TINYFISH_FINDINGS,
      steps: streamed.steps,
      error: streamed.error,
    };

    if (streamed.runId) {
      try {
        const polled = await getRealTinyFishRun(streamed.runId, args.url, args.heuristics);
        finalResult = {
          ...polled,
          streamingUrl: streamed.streamingUrl || polled.streamingUrl,
          steps: mergeSteps(streamed.steps, polled.steps),
          error: streamed.error || polled.error,
        };
      } catch {
        const normalized = normalizeTinyFishAutomationResult(
          streamed.resultPayload,
          streamed.steps,
          args.url,
          args.heuristics,
        );

        finalResult = {
          ...finalResult,
          finalUrl: normalized.finalUrl,
          findings: normalized.findings,
        };
      }
    } else {
      const normalized = normalizeTinyFishAutomationResult(
        streamed.resultPayload,
        streamed.steps,
        args.url,
        args.heuristics,
      );

      finalResult = {
        ...finalResult,
        finalUrl: normalized.finalUrl,
        findings: normalized.findings,
      };
    }

    if (
      finalResult.state !== "completed" &&
      finalResult.state !== "failed" &&
      finalResult.state !== "cancelled"
    ) {
      finalResult = {
        ...finalResult,
        state: "completed",
      };
    }

    return finalResult;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return {
        runId: "",
        state: "failed",
        streamingUrl: null,
        finalUrl: null,
        findings: DEFAULT_TINYFISH_FINDINGS,
        steps: [],
        error: `TinyFish inspection timed out after ${Math.floor(MAX_RUN_DURATION_MS / 1000)} seconds.`,
      };
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
