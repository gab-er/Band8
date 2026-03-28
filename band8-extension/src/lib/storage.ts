import { normalizeUrl } from "@/lib/url";
import type {
  InspectionJobResponse,
  SavedInspectionRecord,
  StoredInspectionIndex,
  StoredInspectionSession,
} from "@/types";

const LAST_SESSION_KEY = "phishcentral:last-session";
const INSPECTION_RESULTS_KEY = "phishcentral:inspection-results";
const VERDICT_LABELS: Record<SavedInspectionRecord["verdict"], string> = {
  Safe: "phishCentral: Safe",
  Suspicious: "phishCentral: Suspicious",
  "High Risk": "phishCentral: High Risk",
};

export async function saveLastSession(session: StoredInspectionSession) {
  await chrome.storage.local.set({
    [LAST_SESSION_KEY]: session,
  });
}

export async function getLastSession(): Promise<StoredInspectionSession | null> {
  const stored = await chrome.storage.local.get(LAST_SESSION_KEY);
  return (stored[LAST_SESSION_KEY] as StoredInspectionSession | undefined) ?? null;
}

export async function getInspectionIndex(): Promise<StoredInspectionIndex> {
  const stored = await chrome.storage.local.get(INSPECTION_RESULTS_KEY);
  return (stored[INSPECTION_RESULTS_KEY] as StoredInspectionIndex | undefined) ?? {};
}

async function saveInspectionIndex(index: StoredInspectionIndex) {
  await chrome.storage.local.set({
    [INSPECTION_RESULTS_KEY]: index,
  });
}

function buildInspectionRecord(job: InspectionJobResponse): SavedInspectionRecord | null {
  if (!job.report) {
    return null;
  }

  const normalizedUrl = normalizeUrl(job.report.normalizedUrl);

  if (!normalizedUrl) {
    return null;
  }

  const aliases = [
    normalizedUrl,
    normalizeUrl(job.report.inputUrl),
    normalizeUrl(job.report.finalUrl ?? ""),
  ].filter((alias): alias is string => Boolean(alias));

  return {
    jobId: job.jobId,
    normalizedUrl,
    finalUrl: job.report.finalUrl,
    verdict: job.report.verdict,
    confidence: job.report.confidence,
    summary: job.report.summary,
    checkedAt: job.report.timestamp,
    label: VERDICT_LABELS[job.report.verdict],
    aliases: Array.from(new Set(aliases)),
  };
}

export async function saveInspectionResult(job: InspectionJobResponse) {
  const record = buildInspectionRecord(job);

  if (!record) {
    return null;
  }

  const index = await getInspectionIndex();

  for (const alias of record.aliases) {
    index[alias] = record;
  }

  await saveInspectionIndex(index);
  return record;
}

export async function getInspectionByUrl(url: string) {
  const normalizedUrl = normalizeUrl(url);

  if (!normalizedUrl) {
    return null;
  }

  const index = await getInspectionIndex();
  return index[normalizedUrl] ?? null;
}

export async function listSavedInspectionRecords() {
  const index = await getInspectionIndex();
  const records = Object.values(index);
  const deduped = new Map<string, SavedInspectionRecord>();

  records.forEach((record) => {
    deduped.set(record.jobId, record);
  });

  return Array.from(deduped.values()).sort(
    (left, right) => Date.parse(right.checkedAt) - Date.parse(left.checkedAt),
  );
}
