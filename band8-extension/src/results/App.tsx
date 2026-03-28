import { useEffect, useMemo, useRef, useState } from "react";
import { FlowAnalysisTab } from "@/components/FlowAnalysisTab";
import { GeoAnalysisTab } from "@/components/GeoAnalysisTab";
import { ReportCard } from "@/components/ReportCard";
import { StatusCard } from "@/components/StatusCard";
import { TechnicalDetailsTab } from "@/components/TechnicalDetailsTab";
import { createInspection, getInspection, submitSecurityReport } from "@/lib/api";
import { saveInspectionResult, saveLastSession } from "@/lib/storage";
import type { InspectionJobResponse, SupportedCountry } from "@/types";

const POLL_INTERVAL_MS = 2_000;

type ResultsTab = "overview" | "replay" | "flow" | "geo" | "technical";

function useQueryParams() {
  return useMemo(() => new URLSearchParams(window.location.search), []);
}

function parseBooleanParam(value: string | null) {
  return value === "true" || value === "1";
}

export function ResultsApp() {
  const query = useQueryParams();
  const [job, setJob] = useState<InspectionJobResponse | null>(null);
  const [jobId, setJobId] = useState<string | null>(query.get("jobId"));
  const [submittedUrl] = useState<string>(query.get("url") ?? "");
  const [requestedAnalyzeFlow] = useState<boolean>(
    parseBooleanParam(query.get("analyzeFlow")),
  );
  const [requestedMultiLocation] = useState<boolean>(
    parseBooleanParam(query.get("multiLocation")),
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ResultsTab>("overview");
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [activeFlowStepIndex, setActiveFlowStepIndex] = useState(0);
  const [autoplay, setAutoplay] = useState(false);
  const [selectedStreamCountry, setSelectedStreamCountry] = useState<SupportedCountry | null>(null);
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
          const created = await createInspection(submittedUrl, {
            analyzeFlow: requestedAnalyzeFlow,
            multiLocation: requestedMultiLocation,
          });
          activeJobId = created.jobId;
          setJobId(created.jobId);
          window.history.replaceState(
            {},
            "",
            `${window.location.pathname}?${new URLSearchParams({
              jobId: created.jobId,
              url: submittedUrl,
              analyzeFlow: String(requestedAnalyzeFlow),
              multiLocation: String(requestedMultiLocation),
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
            analyzeFlow: nextJob.analyzeFlow,
            multiLocation: nextJob.multiLocation,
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
  }, [jobId, requestedAnalyzeFlow, requestedMultiLocation, submittedUrl]);

  useEffect(() => {
    setActiveStepIndex(0);
    setActiveFlowStepIndex(0);
    setAutoplay(false);
    setActiveTab("overview");
  }, [job?.jobId]);

  useEffect(() => {
    const availableStreams =
      job?.geoResults?.filter((result) => Boolean(result.streamingUrl)) ?? [];

    if (!job?.multiLocation || availableStreams.length === 0) {
      setSelectedStreamCountry(null);
      return;
    }

    if (
      selectedStreamCountry &&
      availableStreams.some((result) => result.country === selectedStreamCountry)
    ) {
      return;
    }

    setSelectedStreamCountry(availableStreams[0]?.country ?? null);
  }, [job?.geoResults, job?.multiLocation, selectedStreamCountry]);

  const displayUrl = job?.report?.normalizedUrl || submittedUrl;
  const activeStep = job?.steps[activeStepIndex] ?? null;
  const canReport =
    job?.status === "completed" &&
    Boolean(job.report) &&
    job.report?.verdict !== "Safe" &&
    !job.reported;

  const availableGeoStreams =
    job?.geoResults?.filter((result) => Boolean(result.streamingUrl)) ?? [];
  const activeGeoStream = selectedStreamCountry
    ? availableGeoStreams.find((result) => result.country === selectedStreamCountry)
    : availableGeoStreams[0] ?? null;
  const activeStreamingUrl = job?.multiLocation
    ? activeGeoStream?.streamingUrl ?? job.streamingUrl
    : job?.streamingUrl;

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
          {job?.analyzeFlow ? (
            <p className="muted small">Following the suspicious flow safely…</p>
          ) : job?.multiLocation ? (
            <p className="muted small">
              Checking this link from multiple regions to detect cloaking or geo-fenced
              behavior.
            </p>
          ) : null}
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
            streamingUrl={activeStreamingUrl}
            reported={job.reported}
            error={error}
          />

          {job.status === "completed" ? (
            <section className="panel">
              <div className="toolbar-row">
                <div>
                  <p className="eyebrow">Inspection complete</p>
                  <h2 className="section-title">
                    Inspect → explain
                    {job.analyzeFlow ? " → follow journey" : ""}
                    {job.multiLocation ? " → compare geographies" : ""} → annotate
                    → replay → report
                  </h2>
                </div>
                <div className="tab-row">
                  <button
                    className={`tab-button ${activeTab === "overview" ? "tab-active" : ""}`}
                    onClick={() => setActiveTab("overview")}
                    type="button"
                  >
                    Overview
                  </button>
                  <button
                    className={`tab-button ${activeTab === "replay" ? "tab-active" : ""}`}
                    onClick={() => setActiveTab("replay")}
                    type="button"
                  >
                    Replay inspection
                  </button>
                  {job.analyzeFlow ? (
                    <button
                      className={`tab-button ${activeTab === "flow" ? "tab-active" : ""}`}
                      onClick={() => setActiveTab("flow")}
                      type="button"
                    >
                      Flow Analysis
                    </button>
                  ) : null}
                  {job.multiLocation ? (
                    <button
                      className={`tab-button ${activeTab === "geo" ? "tab-active" : ""}`}
                      onClick={() => setActiveTab("geo")}
                      type="button"
                    >
                      Geo Analysis
                    </button>
                  ) : null}
                  <button
                    className={`tab-button ${activeTab === "technical" ? "tab-active" : ""}`}
                    onClick={() => setActiveTab("technical")}
                    type="button"
                  >
                    Technical Details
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

              {job.multiLocation && job.geoResults?.length ? (
                <div className="stream-switcher">
                  <p className="muted small">Checking this link from multiple regions…</p>
                  <div className="stream-country-row">
                    {job.geoResults.map((result) => (
                      <button
                        key={result.country}
                        className={`stream-country-button ${
                          selectedStreamCountry === result.country ? "stream-country-active" : ""
                        }`}
                        disabled={!result.streamingUrl}
                        onClick={() => setSelectedStreamCountry(result.country)}
                        type="button"
                      >
                        {result.country} · {result.status}
                      </button>
                    ))}
                  </div>
                  <div className="geo-progress-grid">
                    {job.geoResults.map((result) => (
                      <article className="subpanel geo-progress-card" key={result.country}>
                        <div className="detail-row">
                          <span>{result.country}</span>
                          <code>{result.status}</code>
                        </div>
                        <p className="muted small">
                          {result.visibleTextSummary ||
                            "Waiting for this region to finish its read-only inspection."}
                        </p>
                      </article>
                    ))}
                  </div>
                </div>
              ) : null}

              {activeStreamingUrl ? (
                <iframe
                  className="stream-frame"
                  src={activeStreamingUrl}
                  title="TinyFish live stream"
                />
              ) : (
                <div className="stream-placeholder">
                  Waiting for the TinyFish stream URL to become available.
                </div>
              )}
            </section>
          ) : null}

          {job.report && activeTab === "overview" ? <ReportCard report={job.report} /> : null}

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
                  per-step screenshots. The verdict and findings are still available in the Overview tab.
                </div>
              )}
            </section>
          ) : null}

          {job.status === "completed" && job.analyzeFlow && activeTab === "flow" && job.flowAnalysis ? (
            <FlowAnalysisTab
              activeStepIndex={activeFlowStepIndex}
              flowAnalysis={job.flowAnalysis}
              onSelectStep={setActiveFlowStepIndex}
            />
          ) : null}

          {job.status === "completed" && job.multiLocation && activeTab === "geo" && job.geoResults ? (
            <GeoAnalysisTab geoDiff={job.geoDiff} geoResults={job.geoResults} />
          ) : null}

          {job.status === "completed" && activeTab === "technical" ? (
            <TechnicalDetailsTab job={job} />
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
