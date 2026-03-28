import { jsonWithCors, optionsResponse } from "@/lib/cors";
import { listJobs } from "@/lib/jobs";

export async function GET() {
  return jsonWithCors({
    jobs: listJobs(),
  });
}

export function OPTIONS() {
  return optionsResponse();
}
