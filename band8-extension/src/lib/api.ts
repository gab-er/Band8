import { API_BASE_URL } from "@/lib/config";
import type {
  CreateInspectionResponse,
  InspectionJobResponse,
  ReportSubmissionResponse,
} from "@/types";

async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || `Request failed with ${response.status}`);
  }

  return (await response.json()) as T;
}

export async function createInspection(
  url: string,
  options: { multiLocation?: boolean; analyzeFlow?: boolean } = {},
) {
  const response = await fetch(`${API_BASE_URL}/api/inspect`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      url,
      analyzeFlow: options.analyzeFlow ?? false,
      multiLocation: options.multiLocation ?? false,
    }),
  });

  return parseJson<CreateInspectionResponse>(response);
}

export async function getInspection(jobId: string) {
  const response = await fetch(`${API_BASE_URL}/api/inspect/${jobId}`);
  return parseJson<InspectionJobResponse>(response);
}

export async function submitSecurityReport(jobId: string) {
  const response = await fetch(`${API_BASE_URL}/api/report`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ jobId }),
  });

  return parseJson<ReportSubmissionResponse>(response);
}
