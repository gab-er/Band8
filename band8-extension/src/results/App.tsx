import { useEffect, useMemo, useRef, useState } from "react";
import { ReportCard } from "@/components/ReportCard";
import { StatusCard } from "@/components/StatusCard";
import { createInspection, getInspection, submitSecurityReport } from "@/lib/api";
import { saveInspectionResult, saveLastSession } from "@/lib/storage";
import type { InspectionJobResponse } from "@/types";

const POLL_INTERVAL_MS = 2_000;

type ResultsTab = "summary" | "replay";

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
  const [activeTab, setActiveTab] = useState<ResultsTab>("summary");
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [autoplay, setAutoplay] = useState(false);
  const [reportState, setReportState] = useState<{
    status: "idle" | "submitting" | "success" | "error";
    message: string | null;
  }>({ status: "idle", message: null });
  const pollHandleRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollHandleRef.current !== null) {
        window.clearInterval(pollHandleRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!autoplay || !job?.steps.length || activeTab !== "replay") {
      return;
    }

    const handle = window.setInterval(() => {
      setActiveStepIndex((currentIndex) => (currentIndex + 1) % job.steps.length);
    }, 2200);

    return () => {
      window.clearInterval(handle);
    };
  }, [activeTab, autoplay, job?.steps]);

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

          if (nextJob.status === "completed" && nextJob.report) {
            await saveInspectionResult(nextJob);
          }

          if (nextJob.status === "completed" || nextJob.status === "failed") {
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

  useEffect(() => {
    setActiveStepIndex(0);
    setAutoplay(false);
  }, [job?.jobId]);

  const displayUrl = job?.report?.normalizedUrl || submittedUrl;
  const activeStep = job?.steps[activeStepIndex] ?? null;
  const canReport =
    job?.status === "completed" &&
    Boolean(job.report) &&
    job.report?.verdict !== "Safe" &&
    !job.reported;

  async function handleReportToSecurity() {
    if (!jobId) {
      return;
    }

    setReportState({
      status: "submitting",
      message: "Sending evidence bundle...",
    });

    try {
      const result = await submitSecurityReport(jobId);
      setReportState({
        status: "success",
        message:
          result.destination === "slack"
            ? "Reported to Slack security webhook."
            : result.destination === "already-reported"
              ? "This inspection was already reported."
              : "Saved to the local Band8 reports log.",
      });

      const refreshed = await getInspection(jobId);
      setJob(refreshed);
    } catch (reportError) {
      setReportState({
        status: "error",
        message:
          reportError instanceof Error
            ? reportError.message
            : "Unable to report this inspection.",
      });
    }
  }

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
            reported={job.reported}
            error={error}
          />

          {job.status === "completed" ? (
            <section className="panel">
              <div className="toolbar-row">
                <div>
                  <p className="eyebrow">Inspection complete</p>
                  <h2 className="section-title">Inspect → explain → annotate → replay → report</h2>
                </div>
                <div className="tab-row">
                  <button
                    className={`tab-button ${activeTab === "summary" ? "tab-active" : ""}`}
                    onClick={() => setActiveTab("summary")}
                    type="button"
                  >
                    Verdict
                  </button>
                  <button
                    className={`tab-button ${activeTab === "replay" ? "tab-active" : ""}`}
                    onClick={() => setActiveTab("replay")}
                    type="button"
                  >
                    Replay inspection
                  </button>
                </div>
              </div>

              {canReport || reportState.message || job.reported ? (
                <div className="action-row">
                  <button
                    className="secondary-button"
                    disabled={!canReport || reportState.status === "submitting"}
                    onClick={handleReportToSecurity}
                    type="button"
                  >
                    {reportState.status === "submitting"
                      ? "Reporting..."
                      : job.reported
                        ? "Reported to Security"
                        : "Report to Security"}
                  </button>
                  {reportState.message ? (
                    <p
                      className={
                        reportState.status === "error"
                          ? "error-callout inline-callout"
                          : "success-callout"
                      }
                    >
                      {reportState.message}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </section>
          ) : null}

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

          {job.report && activeTab === "summary" ? <ReportCard report={job.report} /> : null}

          {job.status === "completed" && activeTab === "replay" ? (
            <section className="panel">
              <div className="stream-header">
                <div>
                  <p className="eyebrow">Replay inspection</p>
                  <h2 className="section-title">Step-by-step timeline</h2>
                </div>
                <p className="muted small">
                  Band8 captured {job.steps.length} replay step{job.steps.length === 1 ? "" : "s"}.
                </p>
              </div>

              {activeStep ? (
                <div className="replay-shell">
                  <div className="replay-stage">
                    {activeStep.screenshotUrl ? (
                      <img
                        alt={activeStep.title}
                        className="replay-image"
                        src={activeStep.screenshotUrl}
                      />
                    ) : (
                      <div className="stream-placeholder">
                        TinyFish did not return a captured snapshot for this step. The URL and
                        action details are still shown on the right.
                      </div>
                    )}
                  </div>

                  <div className="replay-sidebar">
                    <div className="detail-row">
                      <span>Step</span>
                      <code>
                        {activeStepIndex + 1} / {job.steps.length}
                      </code>
                    </div>
                    <div className="detail-row">
                      <span>Action</span>
                      <code>{activeStep.action}</code>
                    </div>
                    <div className="detail-row">
                      <span>Status</span>
                      <code>{activeStep.status}</code>
                    </div>
                    {activeStep.url ? (
                      <div className="detail-row">
                        <span>Page URL</span>
                        <code>{activeStep.url}</code>
                      </div>
                    ) : null}
                    <p className="muted block">{activeStep.summary}</p>
                    <div className="action-row">
                      <button
                        className="secondary-button"
                        disabled={activeStepIndex === 0}
                        onClick={() => setActiveStepIndex((index) => Math.max(index - 1, 0))}
                        type="button"
                      >
                        Previous
                      </button>
                      <button
                        className="secondary-button"
                        disabled={activeStepIndex === job.steps.length - 1}
                        onClick={() =>
                          setActiveStepIndex((index) => Math.min(index + 1, job.steps.length - 1))
                        }
                        type="button"
                      >
                        Next
                      </button>
                      <button
                        className="secondary-button"
                        onClick={() => setAutoplay((current) => !current)}
                        type="button"
                      >
                        {autoplay ? "Pause autoplay" : "Start autoplay"}
                      </button>
                    </div>
                    <div className="timeline-list">
                      {job.steps.map((step, index) => (
                        <button
                          key={step.id}
                          className={`timeline-item ${index === activeStepIndex ? "timeline-active" : ""}`}
                          onClick={() => setActiveStepIndex(index)}
                          type="button"
                        >
                          <strong>{step.title}</strong>
                          <span>{step.summary}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="stream-placeholder">
                  TinyFish completed the inspection, but this run did not return replay steps or
                  per-step screenshots. The verdict and findings are still available in the Verdict tab.
                </div>
              )}
            </section>
          ) : null}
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
