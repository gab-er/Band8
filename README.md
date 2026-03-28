# phishCentral

phishCentral is an MVP Chrome extension plus Next.js backend for safely inspecting suspicious links in a remote browser before a user opens them locally.

## What is included

- `band8-extension`: Manifest V3 extension built with React, TypeScript, and Vite
- `band8-backend`: Next.js App Router backend with the inspection APIs, TinyFish abstraction, heuristics, and OpenAI synthesis

## MVP flow

1. The user pastes a URL into the popup or right-clicks a link and chooses `Inspect with phishCentral`.
2. The extension creates an inspection job through `POST /api/inspect`.
3. The backend runs deterministic heuristics, starts a TinyFish remote browser inspection, and exposes a live stream URL while the job is active.
4. When the optional multi-location toggle is on, phishCentral runs the same inspection in parallel through the default TinyFish proxy countries `US`, `GB`, `JP`, and `AU`.
5. When the optional `Analyze full flow` toggle is on, phishCentral safely follows a limited suspicious journey in a remote browser and records when the flow becomes risky.
6. When the run finishes, the backend combines TinyFish findings with heuristics and asks OpenAI for a structured, explainable verdict.
7. The extension polls `GET /api/inspect/:jobId`, renders the live stream and final report, stores completed inspections locally, labels matching links on pages, and supports replay plus reporting.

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

6. After changing the extension code, reload the unpacked extension in Chrome and refresh any tabs you want to annotate with phishCentral badges.

## Environment

### Backend

- `OPENAI_API_KEY`: Optional. If absent, phishCentral falls back to deterministic explanation synthesis.
- `OPENAI_MODEL`: Optional. Defaults to `gpt-4.1-mini`.
- `TINYFISH_API_BASE_URL`: Optional. Defaults to `https://agent.tinyfish.ai`.
- `TINYFISH_API_KEY`: Required for live TinyFish calls. Sent in the `X-API-Key` header. If absent, the backend uses a local mock TinyFish adapter for the MVP.
- `TINYFISH_DEBUG_LOGS`: Optional. Set to `true` to print TinyFish SSE events and parsed replay fields in the backend console while debugging replay issues.
- `PHISHCENTRAL_PUBLIC_BASE_URL`: Optional. Defaults to `http://localhost:3000` and is used for fallback stream URLs.
- `SLACK_WEBHOOK_URL`: Optional. If set, `POST /api/report` sends evidence bundles to Slack. If absent, phishCentral stores reports in the in-memory demo log exposed by `GET /api/reports`.

### Extension

- `VITE_PHISHCENTRAL_API_BASE_URL`: Defaults to `http://localhost:3000`.

## Notes

- The job store is intentionally in-memory for the MVP.
- The TinyFish client now targets TinyFish remote browser automation with `stealth` mode enabled and, for multi-location scans, proxy geographies limited to the supported MVP set: `US`, `GB`, `CA`, `DE`, `FR`, `JP`, `AU`.
- The multi-location toggle currently uses the default comparison set `US`, `GB`, `JP`, `AU`.
- Flow Analysis is a separate mode that safely follows up to a limited number of steps in a single remote run.
- `Analyze full flow` and multi-location inspection are intentionally not supported together in this MVP. The backend returns a friendly error if both are enabled.
- The extension results page is used instead of a side panel to keep the first version simple.
- Completed inspections are stored in extension local storage and used by the content script to annotate matching links with `Checked by phishCentral`, `phishCentral: Suspicious`, or `phishCentral: High Risk` badges.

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
4. Inspect one of those links in phishCentral until it completes.
5. Refresh the page with those links.
6. Matching links should show a badge like `Checked by phishCentral` or `phishCentral: Suspicious`.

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

### 3. Multi-location toggle OFF vs ON

1. Start the backend with `npm run dev:backend`.
2. Load the unpacked extension from `band8-extension/dist`.
3. In the popup, leave `Inspect from multiple locations` OFF and inspect a URL.
4. Confirm the result behaves like a standard single-country inspection with Overview, Replay, and Technical Details.
5. Inspect another URL with `Inspect from multiple locations` ON.
6. Confirm the live view shows per-country progress for `US`, `GB`, `JP`, and `AU`.
7. After completion, open the `Geo Analysis` tab and verify the banner, country cards, final URLs, and any geo-variance reasons.

### 4. Flow analysis OFF vs ON

1. Start the backend with `npm run dev:backend`.
2. Load the unpacked extension from `band8-extension/dist`.
3. Inspect a URL with `Analyze full flow` OFF and confirm the normal Overview and Replay behavior still works.
4. Inspect another URL with `Analyze full flow` ON.
5. Watch the live TinyFish stream while phishCentral follows the suspicious flow safely.
6. After completion, open the `Flow Analysis` tab and verify:
   - the summary banner
   - the first suspicious step marker
   - per-step screenshots where TinyFish returned them
   - per-step reasons, URLs, domains, and risk badges
7. Try enabling both `Analyze full flow` and multi-location together and confirm the UI/backend reject that combination with a friendly MVP message.

### 5. Report to Security

1. Complete an inspection with verdict `Suspicious` or `High Risk`.
2. Click `Report to Security` from the results page.
3. If `SLACK_WEBHOOK_URL` is set, verify the Slack message arrived.
4. If Slack is not configured, open `http://localhost:3000/api/reports` to view the stored evidence bundle.

## TinyFish step and screenshot assumptions

phishCentral currently assumes TinyFish progress or final run payloads may expose step or replay fields like:

- `id`
- `title` or `name`
- `action`
- `status`
- `url`, `page_url`, or `pageUrl`
- `summary`, `description`, or `observation`
- `screenshot_url`, `screenshotUrl`, `image_url`, `imageUrl`, `snapshot_url`, or `snapshotUrl`
- `screenshot_base64`, `screenshotBase64`, `image_base64`, `imageBase64`, `snapshot_base64`, or `snapshotBase64`
- `started_at`, `startedAt`, `completed_at`, `completedAt`, or `finished_at`

For geo analysis, phishCentral uses the first returned step snapshot per country as the country thumbnail. If TinyFish omits step screenshots, phishCentral still shows per-country findings, URLs, and status without inventing real page captures. Mock-mode runs still use synthetic replay frames for demo purposes.

For Flow Analysis, phishCentral fetches the completed run with `?screenshots=base64` and uses returned step screenshots as the journey evidence. If TinyFish omits screenshots for a step, phishCentral still renders the step analysis and reasons without fabricating a real page snapshot.
