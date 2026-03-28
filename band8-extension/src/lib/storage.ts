import type { StoredInspectionSession } from "@/types";

const LAST_SESSION_KEY = "band8:last-session";

export async function saveLastSession(session: StoredInspectionSession) {
  await chrome.storage.local.set({
    [LAST_SESSION_KEY]: session,
  });
}

export async function getLastSession(): Promise<StoredInspectionSession | null> {
  const stored = await chrome.storage.local.get(LAST_SESSION_KEY);
  return (stored[LAST_SESSION_KEY] as StoredInspectionSession | undefined) ?? null;
}
