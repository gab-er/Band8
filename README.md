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
5. The extension polls `GET /api/inspect/:jobId` and renders the live stream and final report.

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

## Environment

### Backend

- `OPENAI_API_KEY`: Optional. If absent, Band8 falls back to deterministic explanation synthesis.
- `OPENAI_MODEL`: Optional. Defaults to `gpt-4.1-mini`.
- `TINYFISH_API_BASE_URL`: Optional. Defaults to `https://agent.tinyfish.ai`.
- `TINYFISH_API_KEY`: Required for live TinyFish calls. Sent in the `X-API-Key` header. If absent, the backend uses a local mock TinyFish adapter for the MVP.
- `BAND8_PUBLIC_BASE_URL`: Optional. Defaults to `http://localhost:3000` and is used for fallback stream URLs.

### Extension

- `VITE_BAND8_API_BASE_URL`: Defaults to `http://localhost:3000`.

## Notes

- The job store is intentionally in-memory for the MVP.
- The TinyFish client now targets the documented TinyFish async automation endpoints and polls run status for `streaming_url` and final results.
- The extension results page is used instead of a side panel to keep the first version simple.
