import type { InspectionStatus } from "@/types";

type StatusCardProps = {
  status: InspectionStatus;
  normalizedUrl?: string;
  streamingUrl?: string | null;
  reported?: boolean;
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
  reported,
  error,
}: StatusCardProps) {
  return (
    <section className="panel">
      <div className={`status-badge ${statusTone[status]}`}>{status}</div>
      <h2 className="section-title">Inspection status</h2>
      <p className="muted">
        {status === "queued" && "phishCentral has queued the remote inspection."}
        {status === "running" &&
          "phishCentral inspected this link safely in a remote browser and is still gathering evidence."}
        {status === "completed" &&
          "Inspection complete. phishCentral generated an explainable verdict and saved it for link annotations."}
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
      {reported ? (
        <div className="detail-row">
          <span>Reported</span>
          <code>Sent to security workflow</code>
        </div>
      ) : null}
      {error ? <p className="error-callout">{error}</p> : null}
    </section>
  );
}
