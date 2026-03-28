import { z } from "zod";
import { jsonWithCors, optionsResponse } from "@/lib/cors";
import { submitReport } from "@/lib/reporting";

const reportSchema = z.object({
  jobId: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const body = reportSchema.parse(await request.json());
    const result = await submitReport(body.jobId);

    return jsonWithCors({
      success: true,
      destination: result.destination,
      report: result.report,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to submit the report.";

    return jsonWithCors(
      {
        success: false,
        error: message,
      },
      { status: 400 },
    );
  }
}

export function OPTIONS() {
  return optionsResponse();
}
