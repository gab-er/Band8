import { jsonWithCors, optionsResponse } from "@/lib/cors";
import { listReports } from "@/lib/reportsStore";

export async function GET() {
  return jsonWithCors({
    reports: listReports(),
  });
}

export function OPTIONS() {
  return optionsResponse();
}
