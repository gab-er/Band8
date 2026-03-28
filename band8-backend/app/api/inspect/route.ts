import { z } from "zod";
import { jsonWithCors, optionsResponse } from "@/lib/cors";
import { normalizeUrl } from "@/lib/heuristics";
import { createJob } from "@/lib/jobs";
import { runInspectionJob } from "@/lib/orchestrator";

const inspectSchema = z.object({
  url: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const body = inspectSchema.parse(await request.json());
    const normalizedUrl = normalizeUrl(body.url);
    const job = createJob(body.url, normalizedUrl);

    void runInspectionJob(job.jobId);

    return jsonWithCors({
      jobId: job.jobId,
      status: job.status,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Invalid request payload.";

    return jsonWithCors(
      {
        error: message,
      },
      { status: 400 },
    );
  }
}

export function OPTIONS() {
  return optionsResponse();
}
