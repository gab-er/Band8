import { analyzeUrlHeuristics, mergeHeuristicsWithTinyFish, normalizeUrl } from "@/lib/heuristics";
import { completeJob, failJob, getJob, markJobRunning, updateJob } from "@/lib/jobs";
import { synthesizeRiskReport } from "@/lib/openai";
import { inspectWithTinyFish } from "@/lib/tinyfish";

export async function runInspectionJob(jobId: string) {
  const job = getJob(jobId);

  if (!job) {
    return;
  }

  try {
    const normalizedUrl = normalizeUrl(job.inputUrl);
    const initialHeuristics = analyzeUrlHeuristics(normalizedUrl);

    updateJob(jobId, {
      status: "running",
      error: null,
    });

    const tinyfishResult = await inspectWithTinyFish({
      jobId,
      url: normalizedUrl,
      heuristics: initialHeuristics,
      onProgress: ({ runId, state, streamingUrl, steps }) => {
        markJobRunning(jobId, {
          tinyfishRunId: runId,
          tinyfishState: state,
          streamingUrl,
          steps,
        });
      },
    });

    if (tinyfishResult.state === "failed" || tinyfishResult.state === "cancelled") {
      failJob(
        jobId,
        tinyfishResult.error || "TinyFish inspection did not complete successfully.",
        tinyfishResult.state,
      );
      return;
    }

    const mergedHeuristics = mergeHeuristicsWithTinyFish(
      initialHeuristics,
      tinyfishResult.findings,
    );

    const explanation = await synthesizeRiskReport({
      inputUrl: job.inputUrl,
      normalizedUrl,
      finalUrl: tinyfishResult.finalUrl,
      heuristics: mergedHeuristics,
      tinyfishFindings: tinyfishResult.findings,
    });

    completeJob(jobId, {
      finalUrl: tinyfishResult.finalUrl,
      steps: tinyfishResult.steps,
      report: {
      inputUrl: job.inputUrl,
      normalizedUrl,
      finalUrl: tinyfishResult.finalUrl,
      verdict: explanation.verdict,
      confidence: explanation.confidence,
      summary: explanation.summary,
      reasons: explanation.reasons,
      heuristics: mergedHeuristics,
      tinyfishFindings: tinyfishResult.findings,
      timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Inspection failed.";
    failJob(jobId, message);
  }
}
