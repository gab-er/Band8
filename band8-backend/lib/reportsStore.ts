import type { SecurityReport } from "@/lib/types";

type ReportsStore = SecurityReport[];

declare global {
  var __phishcentralReports: ReportsStore | undefined;
}

const store = globalThis.__phishcentralReports ?? [];

if (!globalThis.__phishcentralReports) {
  globalThis.__phishcentralReports = store;
}

export function saveReport(report: SecurityReport) {
  store.unshift(report);
  return report;
}

export function listReports() {
  return [...store];
}
