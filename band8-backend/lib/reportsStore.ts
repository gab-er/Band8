import type { SecurityReport } from "@/lib/types";

type ReportsStore = SecurityReport[];

declare global {
  var __band8Reports: ReportsStore | undefined;
}

const store = globalThis.__band8Reports ?? [];

if (!globalThis.__band8Reports) {
  globalThis.__band8Reports = store;
}

export function saveReport(report: SecurityReport) {
  store.unshift(report);
  return report;
}

export function listReports() {
  return [...store];
}
