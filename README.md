# Band8

Band8 is an MVP Chrome extension plus Next.js backend for safely inspecting suspicious links in a remote browser before a user opens them locally.

## What is included

- `band8-extension`: Manifest V3 extension built with React, TypeScript, and Vite
- `band8-backend`: Next.js App Router backend with the inspection APIs, TinyFish abstraction, heuristics, and OpenAI synthesis

## MVP flow

1. The user pastes a URL into the popup or right-clicks a link and chooses `Inspect with Band8`.
2. The extension creates an inspection job through `POST /api/inspect`.
3. The backend runs deterministic heuristics, starts a TinyFish async automation run, and exposes a live stream URL while the job is active.
4. When the run finishes, the backend combines TinyFish findings with heuristics and asks OpenAI for a structured, explainable verdict.
5. The extension polls `GET /api/inspect/:jobId`, renders the live stream and final report, stores completed inspections locally, labels matching links on pages, and supports replay plus reporting.

## Local setup

1. Install dependencies from the repo root:

```bash
npm install
```

2. Copy environment examples:

```bash
cp band8-backend/.env.example band8-backend/.env.local
cp band8-extension/.env.example band8-extension/.env
```

3. Run the backend:

```bash
npm run dev:backend
```

4. Build the extension:

```bash
npm run build:extension
```

5. Load `band8-extension/dist` as an unpacked Chrome extension.

6. After changing the extension code, reload the unpacked extension in Chrome and refresh any tabs you want to annotate with Band8 badges.

## Environment

### Backend

- `OPENAI_API_KEY`: Optional. If absent, Band8 falls back to deterministic explanation synthesis.
- `OPENAI_MODEL`: Optional. Defaults to `gpt-4.1-mini`.
- `TINYFISH_API_BASE_URL`: Optional. Defaults to `https://agent.tinyfish.ai`.
- `TINYFISH_API_KEY`: Required for live TinyFish calls. Sent in the `X-API-Key` header. If absent, the backend uses a local mock TinyFish adapter for the MVP.
- `BAND8_PUBLIC_BASE_URL`: Optional. Defaults to `http://localhost:3000` and is used for fallback stream URLs.
- `SLACK_WEBHOOK_URL`: Optional. If set, `POST /api/report` sends evidence bundles to Slack. If absent, Band8 stores reports in the in-memory demo log exposed by `GET /api/reports`.

### Extension

- `VITE_BAND8_API_BASE_URL`: Defaults to `http://localhost:3000`.

## Notes

- The job store is intentionally in-memory for the MVP.
- The TinyFish client now targets the documented TinyFish async automation endpoints and polls run status for `streaming_url` and final results.
- The extension results page is used instead of a side panel to keep the first version simple.
- Completed inspections are stored in extension local storage and used by the content script to annotate matching links with `Checked by Band8`, `Band8: Suspicious`, or `Band8: High Risk` badges.

## New APIs

- `POST /api/report`
  Sends a completed non-safe inspection to Slack when `SLACK_WEBHOOK_URL` is configured, otherwise stores it in memory for demo review.
- `GET /api/reports`
  Returns locally stored security reports when Slack is not configured or when you want to inspect the demo log.

## How to test locally

### 1. Annotated links

1. Start the backend with `npm run dev:backend`.
2. Load the unpacked extension from `band8-extension/dist`.
3. Visit any page with multiple links.
4. Inspect one of those links in Band8 until it completes.
5. Refresh the page with those links.
6. Matching links should show a badge like `Checked by Band8` or `Band8: Suspicious`.

Suggested mock URLs:

- `https://example.com`
- `https://bit.ly/reset-password`
- `https://secure-paypal-account-alert.zip/verify-now`
- `https://browser-update.example/allow-notifications`

### 2. Replay timeline

1. Run an inspection to completion.
2. Open the results page.
3. Switch to `Replay inspection`.
4. Use `Previous`, `Next`, or `Start autoplay` to step through the captured timeline.

### 3. Report to Security

1. Complete an inspection with verdict `Suspicious` or `High Risk`.
2. Click `Report to Security` from the results page.
3. If `SLACK_WEBHOOK_URL` is set, verify the Slack message arrived.
4. If Slack is not configured, open `http://localhost:3000/api/reports` to view the stored evidence bundle.

## TinyFish step and screenshot assumptions

Band8 currently assumes `GET /v1/runs/:runId` may return a `steps` array containing fields like:

- `id`
- `title` or `name`
- `action`
- `status`
- `url`, `page_url`, or `pageUrl`
- `summary`, `description`, or `observation`
- `screenshot_url`, `screenshotUrl`, `image_url`, or `imageUrl`
- `started_at`, `startedAt`, `completed_at`, `completedAt`, or `finished_at`

If TinyFish omits step screenshots, Band8 generates lightweight SVG replay placeholders so the replay tab still works in the MVP.
