import { z } from "zod";
import { jsonWithCors, optionsResponse } from "@/lib/cors";
import { DEFAULT_MULTI_LOCATION_COUNTRIES } from "@/lib/geoDiff";
import { normalizeUrl } from "@/lib/heuristics";
import { createJob } from "@/lib/jobs";
import { runInspectionJob } from "@/lib/orchestrator";

const inspectSchema = z.object({
  url: z.string().min(1),
  multiLocation: z.boolean().optional().default(false),
  analyzeFlow: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  try {
    const body = inspectSchema.parse(await request.json());
    if (body.analyzeFlow && body.multiLocation) {
      return jsonWithCors(
        {
          error:
            "Analyze full flow and multi-location inspection are not supported together in this MVP yet.",
        },
        { status: 400 },
      );
    }

    const normalizedUrl = normalizeUrl(body.url);
    const job = createJob(body.url, normalizedUrl, {
      analyzeFlow: body.analyzeFlow,
      multiLocation: body.multiLocation,
      countries: body.multiLocation ? DEFAULT_MULTI_LOCATION_COUNTRIES : [],
    });

    void runInspectionJob(job.jobId);

    return jsonWithCors({
      jobId: job.jobId,
      status: job.status,
      analyzeFlow: job.analyzeFlow,
      multiLocation: job.multiLocation,
      mode: job.mode,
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
