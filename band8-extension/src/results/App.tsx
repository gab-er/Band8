import { useEffect, useMemo, useRef, useState } from "react";
import { ReportCard } from "@/components/ReportCard";
import { StatusCard } from "@/components/StatusCard";
import { createInspection, getInspection } from "@/lib/api";
import { saveLastSession } from "@/lib/storage";
import type { InspectionJobResponse } from "@/types";

const POLL_INTERVAL_MS = 2_000;

function useQueryParams() {
  return useMemo(() => new URLSearchParams(window.location.search), []);
}

export function ResultsApp() {
  const query = useQueryParams();
  const [job, setJob] = useState<InspectionJobResponse | null>(null);
  const [jobId, setJobId] = useState<string | null>(query.get("jobId"));
  const [submittedUrl] = useState<string>(query.get("url") ?? "");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pollHandleRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollHandleRef.current !== null) {
        window.clearInterval(pollHandleRef.current);
      }
    };
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        let activeJobId = jobId;

        if (!activeJobId && submittedUrl) {
          const created = await createInspection(submittedUrl);
          activeJobId = created.jobId;
          setJobId(created.jobId);
          window.history.replaceState(
            {},
            "",
            `${window.location.pathname}?${new URLSearchParams({
              jobId: created.jobId,
              url: submittedUrl,
            }).toString()}`,
          );
        }

        if (!activeJobId) {
          setError("No inspection job was provided.");
          setLoading(false);
          return;
        }

        const fetchAndStoreJob = async () => {
          const nextJob = await getInspection(activeJobId!);
          setJob(nextJob);
          setError(nextJob.error);

          await saveLastSession({
            jobId: nextJob.jobId,
            url: nextJob.report?.normalizedUrl || submittedUrl,
            status: nextJob.status,
            updatedAt: new Date().toISOString(),
          });

          if (
            nextJob.status === "completed" ||
            nextJob.status === "failed"
          ) {
            if (pollHandleRef.current !== null) {
              window.clearInterval(pollHandleRef.current);
              pollHandleRef.current = null;
            }
          }

          setLoading(false);
        };

        await fetchAndStoreJob();

        if (pollHandleRef.current === null) {
          pollHandleRef.current = window.setInterval(() => {
            void fetchAndStoreJob();
          }, POLL_INTERVAL_MS);
        }
      } catch (inspectionError) {
        setError(
          inspectionError instanceof Error
            ? inspectionError.message
            : "Unable to load the inspection job.",
        );
        setLoading(false);
      }
    })();
  }, [jobId, submittedUrl]);

  const displayUrl = job?.report?.normalizedUrl || submittedUrl;

  return (
    <main className="results-shell">
      <section className="hero-strip">
        <div>
          <p className="eyebrow">Band8 report</p>
          <h1>Remote link inspection</h1>
        </div>
        {jobId ? <code className="job-pill">{jobId}</code> : null}
      </section>

      {loading && !job ? (
        <section className="panel">
          <h2 className="section-title">Preparing inspection</h2>
          <p className="muted">Band8 is creating the job and connecting to TinyFish.</p>
        </section>
      ) : null}

      {job ? (
        <>
          <StatusCard
            status={job.status}
            normalizedUrl={displayUrl}
            streamingUrl={job.streamingUrl}
            error={error}
          />

          {job.status === "running" || job.status === "queued" ? (
            <section className="panel">
              <div className="stream-header">
                <div>
                  <p className="eyebrow">Live TinyFish stream</p>
                  <h2 className="section-title">Remote browser view</h2>
                </div>
                <p className="muted small">
                  Read-only policy: no credentials, no form submissions, no downloads,
                  and no permission approvals.
                </p>
              </div>
              {job.streamingUrl ? (
                <iframe
                  className="stream-frame"
                  src={job.streamingUrl}
                  title="TinyFish live stream"
                />
              ) : (
                <div className="stream-placeholder">
                  Waiting for the TinyFish stream URL to become available.
                </div>
              )}
            </section>
          ) : null}

          {job.report ? <ReportCard report={job.report} /> : null}
        </>
      ) : null}

      {!loading && !job ? (
        <section className="panel">
          <h2 className="section-title">No report available</h2>
          <p className="muted">
            Open this page from the popup or from the right-click link action to start
            an inspection.
          </p>
        </section>
      ) : null}
    </main>
  );
}
