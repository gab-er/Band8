import type { InspectionJob, InspectionStatus, InspectionStep, TinyFishRunState } from "@/lib/types";

type JobStore = Map<string, InspectionJob>;

declare global {
  var __band8Jobs: JobStore | undefined;
}

const store = globalThis.__band8Jobs ?? new Map<string, InspectionJob>();

if (!globalThis.__band8Jobs) {
  globalThis.__band8Jobs = store;
}

function touchJob(job: InspectionJob): InspectionJob {
  return {
    ...job,
    updatedAt: new Date().toISOString(),
  };
}

export function createJob(inputUrl: string, normalizedUrl: string): InspectionJob {
  const job: InspectionJob = {
    jobId: crypto.randomUUID(),
    inputUrl,
    normalizedUrl,
    finalUrl: null,
    status: "queued",
    streamingUrl: null,
    steps: [],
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
  },
) {
  return updateJob(jobId, {
    status: "completed",
    report: payload.report,
    finalUrl: payload.finalUrl ?? payload.report?.finalUrl ?? null,
    steps: payload.steps ?? [],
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
