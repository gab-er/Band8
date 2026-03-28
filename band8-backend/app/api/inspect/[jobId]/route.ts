import { jsonWithCors, optionsResponse } from "@/lib/cors";
import { getJob } from "@/lib/jobs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await params;
  const job = getJob(jobId);

  if (!job) {
    return jsonWithCors(
      {
        error: "Job not found.",
      },
      { status: 404 },
    );
  }

  return jsonWithCors({
    jobId: job.jobId,
    status: job.status,
    analyzeFlow: job.analyzeFlow,
    multiLocation: job.multiLocation,
    mode: job.mode,
    finalUrl: job.finalUrl,
    streamingUrl: job.streamingUrl,
    steps: job.steps,
    geoResults: job.geoResults,
    geoDiff: job.geoDiff,
    flowAnalysis: job.flowAnalysis,
    reported: job.reported,
    report: job.report,
    error: job.error,
  });
}

export function OPTIONS() {
  return optionsResponse();
}
