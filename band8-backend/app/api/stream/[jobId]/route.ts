import { NextResponse } from "next/server";
import { getJob } from "@/lib/jobs";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await params;
  const job = getJob(jobId);

  if (!job) {
    return new NextResponse("<h1>phishCentral stream unavailable</h1>", {
      status: 404,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
      },
    });
  }

  const title =
    job.report?.tinyfishFindings.pageTitle ||
    (job.status === "failed" ? "Inspection failed" : "Inspecting remotely");
  const summary =
    job.report?.tinyfishFindings.visibleTextSummary ||
    "TinyFish is observing the page in a read-only remote browser.";
  const iframeHtml = `
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    ${
      job.status === "running" || job.status === "queued"
        ? '<meta http-equiv="refresh" content="3" />'
        : ""
    }
    <style>
      :root {
        color-scheme: light;
        --bg: #121823;
        --panel: rgba(12, 19, 31, 0.84);
        --chrome: #203043;
        --text: #f3f7fb;
        --muted: #adc1d6;
        --accent: #5fd1b7;
        --warning: #f7b955;
        --danger: #ef7373;
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 18px;
        background:
          radial-gradient(circle at top left, rgba(95, 209, 183, 0.18), transparent 30%),
          radial-gradient(circle at bottom right, rgba(247, 185, 85, 0.14), transparent 28%),
          linear-gradient(180deg, #0d1420 0%, #101826 100%);
        font-family: "Segoe UI", sans-serif;
        color: var(--text);
      }

      .window {
        width: min(860px, 100%);
        border-radius: 20px;
        overflow: hidden;
        border: 1px solid rgba(173, 193, 214, 0.18);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);
      }

      .toolbar {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 14px 18px;
        background: var(--chrome);
      }

      .lights {
        display: flex;
        gap: 7px;
      }

      .light {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.24);
      }

      .address {
        flex: 1;
        padding: 10px 12px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.06);
        color: var(--muted);
        font-size: 12px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .viewport {
        min-height: 420px;
        padding: 30px;
        background:
          linear-gradient(180deg, rgba(255, 255, 255, 0.03), transparent),
          var(--panel);
      }

      .status {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        padding: 8px 12px;
        border-radius: 999px;
        font-size: 12px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        background: rgba(95, 209, 183, 0.14);
        color: ${job.status === "failed" ? "var(--danger)" : "var(--accent)"};
      }

      .pulse {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: currentColor;
        box-shadow: 0 0 0 0 currentColor;
        animation: pulse 1.6s infinite;
      }

      @keyframes pulse {
        0% { box-shadow: 0 0 0 0 rgba(95, 209, 183, 0.55); }
        70% { box-shadow: 0 0 0 12px rgba(95, 209, 183, 0); }
        100% { box-shadow: 0 0 0 0 rgba(95, 209, 183, 0); }
      }

      h1 {
        margin: 22px 0 10px;
        font-size: 30px;
      }

      p {
        margin: 0 0 14px;
        max-width: 64ch;
        color: var(--muted);
        line-height: 1.65;
      }

      .signals {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
        gap: 12px;
        margin-top: 20px;
      }

      .signal {
        padding: 14px;
        border-radius: 14px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(173, 193, 214, 0.12);
      }

      .signal strong {
        display: block;
        margin-bottom: 6px;
      }
    </style>
  </head>
  <body>
    <div class="window">
      <div class="toolbar">
        <div class="lights">
          <span class="light"></span>
          <span class="light"></span>
          <span class="light"></span>
        </div>
        <div class="address">${escapeHtml(job.normalizedUrl)}</div>
      </div>
      <div class="viewport">
        <div class="status">
          <span class="pulse"></span>
          ${escapeHtml(job.status)}
        </div>
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(summary)}</p>
        <div class="signals">
          <div class="signal">
            <strong>Read-only policy</strong>
            Never type credentials or submit forms.
          </div>
          <div class="signal">
            <strong>Downloads</strong>
            Block file downloads and executable prompts.
          </div>
          <div class="signal">
            <strong>Permissions</strong>
            Flag notification, camera, and clipboard prompts.
          </div>
          <div class="signal">
            <strong>Payments</strong>
            Stop if the page requests card or wallet details.
          </div>
        </div>
      </div>
    </div>
  </body>
</html>
`;

  return new NextResponse(iframeHtml, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
