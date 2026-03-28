import type { InspectionStatus } from "@/types";

type StatusCardProps = {
  status: InspectionStatus;
  normalizedUrl?: string;
  streamingUrl?: string | null;
  error?: string | null;
};

const statusTone: Record<InspectionStatus, string> = {
  queued: "status-queued",
  running: "status-running",
  completed: "status-completed",
  failed: "status-failed",
};

export function StatusCard({
  status,
  normalizedUrl,
  streamingUrl,
  error,
}: StatusCardProps) {
  return (
    <section className="panel">
      <div className={`status-badge ${statusTone[status]}`}>{status}</div>
      <h2 className="section-title">Inspection status</h2>
      <p className="muted">
        {status === "queued" && "Band8 has queued the remote inspection."}
        {status === "running" &&
          "TinyFish is inspecting the URL in a read-only remote browser."}
        {status === "completed" &&
          "Band8 finished the inspection and generated an explainable verdict."}
        {status === "failed" &&
          "The inspection did not complete. Review the error below before retrying."}
      </p>
      {normalizedUrl ? (
        <div className="detail-row">
          <span>URL</span>
          <code>{normalizedUrl}</code>
        </div>
      ) : null}
      {streamingUrl ? (
        <div className="detail-row">
          <span>Live stream</span>
          <code>{streamingUrl}</code>
        </div>
      ) : null}
      {error ? <p className="error-callout">{error}</p> : null}
    </section>
  );
}
