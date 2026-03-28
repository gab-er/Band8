import { classifyFlowSteps } from "@/lib/flowClassifier";
import { summarizeFlow } from "@/lib/flowSummary";
import { DEFAULT_MULTI_LOCATION_COUNTRIES, analyzeGeoVariance } from "@/lib/geoDiff";
import {
  analyzeUrlHeuristics,
  countRedirects,
  mergeHeuristicsWithTinyFish,
  normalizeUrl,
} from "@/lib/heuristics";
import {
  completeJob,
  failJob,
  getJob,
  markJobRunning,
  updateGeoResult,
  updateJob,
} from "@/lib/jobs";
import { enhanceFlowNarrative, synthesizeRiskReport } from "@/lib/openai";
import { inspectFlowWithTinyFish, inspectWithTinyFish } from "@/lib/tinyfish";
import type {
  FlowAnalysisReport,
  GeoInspectionResult,
  HeuristicFindings,
  SupportedCountry,
  TinyFishFindings,
  TinyFishRunResult,
} from "@/lib/types";

type CountryRunOutcome = {
  country: SupportedCountry;
  tinyfishResult: TinyFishRunResult;
  geoResult: GeoInspectionResult;
};

function buildCountryReasons(
  heuristics: HeuristicFindings,
  findings: TinyFishFindings,
  finalUrl: string | null,
) {
  const reasons: string[] = [];

  if (finalUrl && findings.redirectChain.length > 1) {
    reasons.push("This region resolved to a different destination after redirects.");
  }

  if (findings.requestedCredentials || findings.hasLoginForm || heuristics.hasLoginForm) {
    reasons.push("This region showed a credential or sign-in prompt.");
  }

  if (findings.requestedPayment || findings.hasPaymentPrompt || heuristics.hasPaymentPrompt) {
    reasons.push("This region showed a payment or billing prompt.");
  }

  if (findings.requestedPermissions || heuristics.suspiciousPermissions) {
    reasons.push("This region asked for browser permissions.");
  }

  if (reasons.length === 0) {
    reasons.push("No high-signal phishing prompts were observed in this region.");
  }

  return reasons;
}

function pickScreenshot(steps: GeoInspectionResult["steps"]) {
  return steps.find((step) => Boolean(step.screenshotUrl))?.screenshotUrl ?? null;
}

function pickPrimaryOutcome(outcomes: CountryRunOutcome[]) {
  return (
    outcomes.find((outcome) => outcome.country === "US" && outcome.tinyfishResult.state === "completed") ||
    outcomes.find((outcome) => outcome.tinyfishResult.state === "completed") ||
    outcomes[0]
  );
}

function toGeoInspectionResult(
  country: SupportedCountry,
  heuristics: HeuristicFindings,
  tinyfishResult: TinyFishRunResult,
): GeoInspectionResult {
  const requestedDownload = /download|attachment|install/i.test(
    tinyfishResult.findings.visibleTextSummary,
  );

  return {
    country,
    runId: tinyfishResult.runId,
    status: tinyfishResult.state,
    streamingUrl: tinyfishResult.streamingUrl,
    finalUrl: tinyfishResult.finalUrl,
    pageTitle: tinyfishResult.findings.pageTitle || null,
    visibleTextSummary: tinyfishResult.findings.visibleTextSummary || null,
    requestedCredentials: tinyfishResult.findings.requestedCredentials,
    requestedPayment: tinyfishResult.findings.requestedPayment,
    requestedPermissions: tinyfishResult.findings.requestedPermissions,
    requestedDownload,
    redirectCount: countRedirects(tinyfishResult.findings.redirectChain),
    redirectChain: tinyfishResult.findings.redirectChain,
    screenshotBase64: pickScreenshot(tinyfishResult.steps),
    reasons: buildCountryReasons(heuristics, tinyfishResult.findings, tinyfishResult.finalUrl),
    steps: tinyfishResult.steps,
    error: tinyfishResult.error ?? null,
  };
}

function aggregateFlowFindings(
  baseFindings: TinyFishFindings,
  flowAnalysis: FlowAnalysisReport,
  fallbackUrl: string,
): TinyFishFindings {
  const flowRedirectChain = flowAnalysis.steps
    .map((step) => step.url)
    .filter((value, index, array): value is string => Boolean(value) && array.indexOf(value) === index);

  return {
    ...baseFindings,
    pageTitle:
      flowAnalysis.steps.at(-1)?.pageTitle ||
      flowAnalysis.steps.at(0)?.pageTitle ||
      baseFindings.pageTitle,
    visibleTextSummary:
      flowAnalysis.steps.at(-1)?.visibleTextSummary ||
      flowAnalysis.summary ||
      baseFindings.visibleTextSummary,
    requestedCredentials:
      baseFindings.requestedCredentials ||
      flowAnalysis.steps.some((step) => step.requestedCredentials),
    requestedPayment:
      baseFindings.requestedPayment ||
      flowAnalysis.steps.some((step) => step.requestedPayment),
    requestedPermissions:
      baseFindings.requestedPermissions ||
      flowAnalysis.steps.some((step) => step.requestedPermissions),
    hasLoginForm:
      baseFindings.hasLoginForm ||
      flowAnalysis.steps.some((step) => step.stepType === "login"),
    hasPaymentPrompt:
      baseFindings.hasPaymentPrompt ||
      flowAnalysis.steps.some((step) => step.stepType === "payment"),
    redirectChain:
      flowRedirectChain.length > 0
        ? flowRedirectChain
        : baseFindings.redirectChain.length > 0
          ? baseFindings.redirectChain
          : [fallbackUrl],
    urgentLanguageIndicators: baseFindings.urgentLanguageIndicators,
    suspiciousPermissionPrompts:
      baseFindings.suspiciousPermissionPrompts.length > 0
        ? baseFindings.suspiciousPermissionPrompts
        : flowAnalysis.steps.some((step) => step.requestedPermissions)
          ? ["permission request"]
          : [],
  };
}

async function runStandardInspection(
  jobId: string,
  inputUrl: string,
  normalizedUrl: string,
  initialHeuristics: HeuristicFindings,
) {
  const tinyfishResult = await inspectWithTinyFish({
    jobId,
    url: normalizedUrl,
    heuristics: initialHeuristics,
    useStealth: true,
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
    inputUrl,
    normalizedUrl,
    finalUrl: tinyfishResult.finalUrl,
    heuristics: mergedHeuristics,
    tinyfishFindings: tinyfishResult.findings,
    analyzeFlow: false,
    multiLocation: false,
  });

  completeJob(jobId, {
    finalUrl: tinyfishResult.finalUrl,
    steps: tinyfishResult.steps,
    streamingUrl: tinyfishResult.streamingUrl,
    report: {
      inputUrl,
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
}

async function runFlowAnalysisInspection(
  jobId: string,
  inputUrl: string,
  normalizedUrl: string,
  initialHeuristics: HeuristicFindings,
) {
  const tinyfishResult = await inspectFlowWithTinyFish({
    jobId,
    url: normalizedUrl,
    heuristics: initialHeuristics,
    useStealth: true,
    onProgress: ({ runId, state, streamingUrl, steps }) => {
      markJobRunning(jobId, {
        tinyfishRunId: runId,
        tinyfishState: state,
        streamingUrl,
        steps,
      });
    },
  });

  if (
    (tinyfishResult.state === "failed" || tinyfishResult.state === "cancelled") &&
    tinyfishResult.steps.length === 0
  ) {
    failJob(
      jobId,
      tinyfishResult.error || "TinyFish flow analysis did not complete successfully.",
      tinyfishResult.state,
    );
    return;
  }

  const classifiedSteps = classifyFlowSteps({
    initialUrl: normalizedUrl,
    heuristics: initialHeuristics,
    steps: tinyfishResult.steps,
    tinyfishFindings: tinyfishResult.findings,
  });

  let flowAnalysis = summarizeFlow(classifiedSteps);

  if (tinyfishResult.state === "failed" || tinyfishResult.state === "cancelled") {
    flowAnalysis = {
      ...flowAnalysis,
      findings: [
        ...flowAnalysis.findings,
        "TinyFish stopped the flow early, so this report is based on the partial journey that was safely observed.",
      ],
      summary: tinyfishResult.error
        ? `${flowAnalysis.summary} ${tinyfishResult.error}`
        : flowAnalysis.summary,
    };
  }

  const enhancedFlow = await enhanceFlowNarrative(flowAnalysis, {
    normalizedUrl,
    heuristics: initialHeuristics,
    tinyfishFindings: tinyfishResult.findings,
  });

  flowAnalysis = {
    ...flowAnalysis,
    summary: enhancedFlow.summary,
    findings: enhancedFlow.findings,
    recommendation: enhancedFlow.recommendation,
  };

  const aggregatedFindings = aggregateFlowFindings(
    tinyfishResult.findings,
    flowAnalysis,
    tinyfishResult.finalUrl ?? normalizedUrl,
  );
  const mergedHeuristics = mergeHeuristicsWithTinyFish(
    initialHeuristics,
    aggregatedFindings,
  );

  const explanation = await synthesizeRiskReport({
    inputUrl,
    normalizedUrl,
    finalUrl: tinyfishResult.finalUrl,
    heuristics: mergedHeuristics,
    tinyfishFindings: aggregatedFindings,
    analyzeFlow: true,
    flowAnalysis,
    multiLocation: false,
  });

  completeJob(jobId, {
    finalUrl: tinyfishResult.finalUrl,
    steps: tinyfishResult.steps,
    streamingUrl: tinyfishResult.streamingUrl,
    flowAnalysis,
    report: {
      inputUrl,
      normalizedUrl,
      finalUrl: tinyfishResult.finalUrl,
      verdict: explanation.verdict,
      confidence: explanation.confidence,
      summary: explanation.summary,
      reasons: explanation.reasons,
      heuristics: mergedHeuristics,
      tinyfishFindings: aggregatedFindings,
      timestamp: new Date().toISOString(),
    },
  });
}

async function runMultiLocationInspection(
  jobId: string,
  inputUrl: string,
  normalizedUrl: string,
  initialHeuristics: HeuristicFindings,
  countries: SupportedCountry[],
) {
  const outcomes = await Promise.all(
    countries.map(async (country) => {
      try {
        const tinyfishResult = await inspectWithTinyFish({
          jobId: `${jobId}:${country}`,
          url: normalizedUrl,
          heuristics: initialHeuristics,
          countryCode: country,
          useStealth: true,
          onProgress: ({ runId, state, streamingUrl, steps }) => {
            updateGeoResult(jobId, country, {
              runId,
              status: state,
              streamingUrl,
              steps,
              error: state === "failed" ? "TinyFish regional inspection failed." : null,
            });
          },
        });

        const geoResult = toGeoInspectionResult(country, initialHeuristics, tinyfishResult);
        updateGeoResult(jobId, country, geoResult);

        return {
          country,
          tinyfishResult,
          geoResult,
        };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "TinyFish regional inspection failed.";
        const failedResult: TinyFishRunResult = {
          runId: "",
          state: "failed",
          streamingUrl: null,
          finalUrl: null,
          findings: {
            pageTitle: "",
            visibleTextSummary: "",
            requestedCredentials: false,
            requestedPayment: false,
            requestedPermissions: false,
            hasLoginForm: false,
            hasPaymentPrompt: false,
            redirectChain: [],
            urgentLanguageIndicators: [],
            suspiciousPermissionPrompts: [],
          },
          steps: [],
          error: message,
        };
        const geoResult = toGeoInspectionResult(country, initialHeuristics, failedResult);
        updateGeoResult(jobId, country, geoResult);
        return {
          country,
          tinyfishResult: failedResult,
          geoResult,
        };
      }
    }),
  );

  const successfulOutcomes = outcomes.filter(
    (outcome) => outcome.tinyfishResult.state === "completed",
  );

  if (successfulOutcomes.length === 0) {
    failJob(jobId, "All regional TinyFish inspections failed.");
    return;
  }

  const primaryOutcome = pickPrimaryOutcome(successfulOutcomes);
  const geoResults = outcomes.map((outcome) => outcome.geoResult);
  const geoDiff = analyzeGeoVariance(geoResults);
  const mergedHeuristics = mergeHeuristicsWithTinyFish(
    initialHeuristics,
    primaryOutcome.tinyfishResult.findings,
  );

  const explanation = await synthesizeRiskReport({
    inputUrl,
    normalizedUrl,
    finalUrl: primaryOutcome.tinyfishResult.finalUrl,
    heuristics: mergedHeuristics,
    tinyfishFindings: primaryOutcome.tinyfishResult.findings,
    analyzeFlow: false,
    multiLocation: true,
    geoResults,
    geoDiff,
  });

  completeJob(jobId, {
    finalUrl: primaryOutcome.tinyfishResult.finalUrl,
    steps: primaryOutcome.tinyfishResult.steps,
    streamingUrl: primaryOutcome.tinyfishResult.streamingUrl,
    geoResults,
    geoDiff,
    report: {
      inputUrl,
      normalizedUrl,
      finalUrl: primaryOutcome.tinyfishResult.finalUrl,
      verdict: explanation.verdict,
      confidence: explanation.confidence,
      summary: explanation.summary,
      reasons: explanation.reasons,
      heuristics: mergedHeuristics,
      tinyfishFindings: primaryOutcome.tinyfishResult.findings,
      timestamp: new Date().toISOString(),
    },
  });
}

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

    if (job.analyzeFlow) {
      await runFlowAnalysisInspection(jobId, job.inputUrl, normalizedUrl, initialHeuristics);
      return;
    }

    if (job.multiLocation) {
      const countries =
        job.geoResults?.map((result) => result.country) ?? DEFAULT_MULTI_LOCATION_COUNTRIES;

      await runMultiLocationInspection(
        jobId,
        job.inputUrl,
        normalizedUrl,
        initialHeuristics,
        countries,
      );
      return;
    }

    await runStandardInspection(jobId, job.inputUrl, normalizedUrl, initialHeuristics);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Inspection failed.";
    failJob(jobId, message);
  }
}
