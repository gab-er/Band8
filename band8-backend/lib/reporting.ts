import { getJob, markJobReported } from "@/lib/jobs";
import { saveReport } from "@/lib/reportsStore";
import type { SecurityReport } from "@/lib/types";

function buildSecurityReport(jobId: string): SecurityReport {
  const job = getJob(jobId);

  if (!job) {
    throw new Error("Inspection job not found.");
  }

  if (job.status !== "completed" || !job.report) {
    throw new Error("Only completed inspections can be reported.");
  }

  if (job.report.verdict === "Safe") {
    throw new Error("Safe inspections do not need to be reported.");
  }

  return {
    jobId: job.jobId,
    inputUrl: job.inputUrl,
    normalizedUrl: job.normalizedUrl,
    finalUrl: job.finalUrl,
    verdict: job.report.verdict,
    confidence: job.report.confidence,
    summary: job.report.summary,
    reasons: job.report.reasons,
    checkedAt: job.report.timestamp,
    heuristics: job.report.heuristics,
    tinyfishFindings: job.report.tinyfishFindings,
    steps: job.steps,
    stepCount: job.steps.length,
  };
}

async function sendToSlack(report: SecurityReport) {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL;

  if (!webhookUrl) {
    return false;
  }

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text: `phishCentral security report: ${report.verdict} (${report.confidence}) for ${report.normalizedUrl}`,
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*phishCentral Report to Security*\n*Verdict:* ${report.verdict}\n*Confidence:* ${report.confidence}\n*URL:* ${report.normalizedUrl}\n*Summary:* ${report.summary}`,
          },
        },
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*Reasons*\n• ${report.reasons.join("\n• ")}`,
          },
        },
        {
          type: "context",
          elements: [
            {
              type: "mrkdwn",
              text: `Checked at ${report.checkedAt} · ${report.stepCount} replay steps captured`,
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`Slack webhook failed with ${response.status}.`);
  }

  return true;
}

export async function submitReport(jobId: string) {
  const job = getJob(jobId);

  if (!job) {
    throw new Error("Inspection job not found.");
  }

  if (job.reported) {
    const existing = buildSecurityReport(jobId);
    return {
      report: existing,
      destination: "already-reported" as const,
    };
  }

  const report = buildSecurityReport(jobId);
  const sentToSlack = await sendToSlack(report);

  if (!sentToSlack) {
    saveReport(report);
  }

  markJobReported(jobId);

  return {
    report,
    destination: sentToSlack ? ("slack" as const) : ("local-store" as const),
  };
}
