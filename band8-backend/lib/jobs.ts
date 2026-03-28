import type {
  FlowAnalysisReport,
  GeoDiffReport,
  GeoInspectionResult,
  InspectionJob,
  InspectionMode,
  InspectionStatus,
  InspectionStep,
  SupportedCountry,
  TinyFishRunState,
} from "@/lib/types";

type JobStore = Map<string, InspectionJob>;

declare global {
  var __phishcentralJobs: JobStore | undefined;
}

const store = globalThis.__phishcentralJobs ?? new Map<string, InspectionJob>();

if (!globalThis.__phishcentralJobs) {
  globalThis.__phishcentralJobs = store;
}

function touchJob(job: InspectionJob): InspectionJob {
  return {
    ...job,
    updatedAt: new Date().toISOString(),
  };
}

function buildInitialGeoResult(country: SupportedCountry): GeoInspectionResult {
  return {
    country,
    runId: "",
    status: "pending",
    streamingUrl: null,
    finalUrl: null,
    pageTitle: null,
    visibleTextSummary: null,
    requestedCredentials: false,
    requestedPayment: false,
    requestedPermissions: false,
    requestedDownload: false,
    redirectCount: 0,
    redirectChain: [],
    screenshotBase64: null,
    reasons: [],
    steps: [],
    error: null,
  };
}

function pickStreamingUrl(job: InspectionJob) {
  if (!job.geoResults?.length) {
    return job.streamingUrl;
  }

  return (
    job.geoResults.find((result) => result.country === "US" && result.streamingUrl)?.streamingUrl ||
    job.geoResults.find((result) => Boolean(result.streamingUrl))?.streamingUrl ||
    null
  );
}

export function createJob(
  inputUrl: string,
  normalizedUrl: string,
  options: {
    analyzeFlow?: boolean;
    multiLocation?: boolean;
    countries?: SupportedCountry[];
  } = {},
): InspectionJob {
  const analyzeFlow = options.analyzeFlow ?? false;
  const multiLocation = options.multiLocation ?? false;
  const mode: InspectionMode = analyzeFlow
    ? "flow_analysis"
    : multiLocation
      ? "multi_location"
      : "standard";
  const job: InspectionJob = {
    jobId: crypto.randomUUID(),
    inputUrl,
    normalizedUrl,
    finalUrl: null,
    status: "queued",
    analyzeFlow,
    multiLocation,
    mode,
    streamingUrl: null,
    steps: [],
    geoResults: multiLocation ? (options.countries ?? []).map(buildInitialGeoResult) : null,
    geoDiff: null,
    flowAnalysis: null,
    reported: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    error: null,
    report: null,
    tinyfishRunId: null,
    tinyfishState: null,
  };

  store.set(job.jobId, job);
  return job;
}

export function getJob(jobId: string): InspectionJob | undefined {
  return store.get(jobId);
}

export function updateJob(
  jobId: string,
  patch: Partial<
    Pick<
      InspectionJob,
      | "status"
      | "error"
      | "report"
      | "finalUrl"
      | "streamingUrl"
      | "steps"
      | "analyzeFlow"
      | "multiLocation"
      | "mode"
      | "geoResults"
      | "geoDiff"
      | "flowAnalysis"
      | "reported"
      | "tinyfishRunId"
      | "tinyfishState"
    >
  >,
): InspectionJob | undefined {
  const current = store.get(jobId);

  if (!current) {
    return undefined;
  }

  const next = touchJob({
    ...current,
    ...patch,
  });

  next.streamingUrl = pickStreamingUrl(next);

  store.set(jobId, next);
  return next;
}

export function markJobRunning(
  jobId: string,
  details: {
    streamingUrl?: string | null;
    tinyfishRunId?: string | null;
    tinyfishState?: TinyFishRunState | null;
    steps?: InspectionStep[];
  } = {},
) {
  return updateJob(jobId, {
    status: "running" satisfies InspectionStatus,
    streamingUrl: details.streamingUrl ?? null,
    steps: details.steps ?? [],
    tinyfishRunId: details.tinyfishRunId ?? null,
    tinyfishState: details.tinyfishState ?? "running",
  });
}

export function completeJob(
  jobId: string,
  payload: {
    report: InspectionJob["report"];
    finalUrl?: string | null;
    steps?: InspectionStep[];
    geoResults?: GeoInspectionResult[] | null;
    geoDiff?: GeoDiffReport | null;
    flowAnalysis?: FlowAnalysisReport | null;
    streamingUrl?: string | null;
  },
) {
  return updateJob(jobId, {
    status: "completed",
    report: payload.report,
    finalUrl: payload.finalUrl ?? payload.report?.finalUrl ?? null,
    steps: payload.steps ?? [],
    geoResults: payload.geoResults ?? null,
    geoDiff: payload.geoDiff ?? null,
    flowAnalysis: payload.flowAnalysis ?? null,
    streamingUrl: payload.streamingUrl ?? null,
    error: null,
    tinyfishState: "completed",
  });
}

export function failJob(jobId: string, error: string, tinyfishState: TinyFishRunState | null = "failed") {
  return updateJob(jobId, {
    status: "failed",
    error,
    tinyfishState,
  });
}

export function markJobReported(jobId: string) {
  return updateJob(jobId, {
    reported: true,
  });
}

export function listJobs(): InspectionJob[] {
  return Array.from(store.values()).sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
  );
}

export function updateGeoResult(
  jobId: string,
  country: SupportedCountry,
  patch: Partial<GeoInspectionResult>,
) {
  const current = store.get(jobId);

  if (!current?.geoResults) {
    return undefined;
  }

  const nextGeoResults = current.geoResults.map((result) =>
    result.country === country ? { ...result, ...patch, country } : result,
  );

  return updateJob(jobId, {
    geoResults: nextGeoResults,
    steps:
      current.steps.length > 0
        ? current.steps
        : nextGeoResults.find((result) => result.country === "US")?.steps ??
          nextGeoResults.find((result) => result.steps.length > 0)?.steps ??
          [],
  });
}
