import { useEffect, useState, type FormEvent } from "react";
import { MultiLocationToggle } from "@/components/MultiLocationToggle";
import { createInspection } from "@/lib/api";
import { getInspectionIndex, getLastSession, saveLastSession } from "@/lib/storage";

export function PopupApp() {
  const [url, setUrl] = useState("");
  const [multiLocation, setMultiLocation] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastJobId, setLastJobId] = useState<string | null>(null);
  const [lastUrl, setLastUrl] = useState<string | null>(null);
  const [checkedCount, setCheckedCount] = useState(0);

  useEffect(() => {
    void (async () => {
      const [session, tabs] = await Promise.all([
        getLastSession(),
        chrome.tabs.query({ active: true, currentWindow: true }),
      ]);

      if (session) {
        setLastJobId(session.jobId);
        setLastUrl(session.url);
      }

      const inspectionIndex = await getInspectionIndex();
      setCheckedCount(
        new Set(Object.values(inspectionIndex).map((record) => record.normalizedUrl)).size,
      );

      const activeTabUrl = tabs[0]?.url;

      if (activeTabUrl && /^https?:\/\//i.test(activeTabUrl)) {
        setUrl(activeTabUrl);
      }
    })();
  }, []);

  async function openResultsPage(query: string) {
    await chrome.tabs.create({
      url: chrome.runtime.getURL(`results.html?${query}`),
    });
  }

  async function handleInspect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const created = await createInspection(url, {
        multiLocation,
      });

      await saveLastSession({
        jobId: created.jobId,
        url,
        status: created.status,
        multiLocation,
        updatedAt: new Date().toISOString(),
      });

      setLastJobId(created.jobId);
      setLastUrl(url);

      await openResultsPage(
        new URLSearchParams({
          jobId: created.jobId,
          url,
          multiLocation: String(multiLocation),
        }).toString(),
      );
    } catch (inspectionError) {
      setError(
        inspectionError instanceof Error
          ? inspectionError.message
          : "Unable to create inspection.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleOpenLastReport() {
    if (!lastJobId || !lastUrl) {
      return;
    }

    await openResultsPage(
      new URLSearchParams({
        jobId: lastJobId,
        url: lastUrl,
      }).toString(),
    );
  }

  return (
    <main className="popup-shell">
      <section className="hero-panel">
        <p className="eyebrow">Band8</p>
        <h1>Inspect suspicious links safely</h1>
        <p className="muted">
          Run a read-only remote browser session through TinyFish before opening a
          suspicious link locally.
        </p>
      </section>

      <form className="panel form-panel" onSubmit={handleInspect}>
        <label className="field-label" htmlFor="inspection-url">
          URL to inspect
        </label>
        <textarea
          id="inspection-url"
          className="input"
          placeholder="https://example.com"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          rows={4}
        />
        <MultiLocationToggle
          checked={multiLocation}
          disabled={loading}
          onChange={setMultiLocation}
        />
        <button className="primary-button" disabled={loading || !url.trim()} type="submit">
          {loading ? "Starting inspection..." : "Inspect safely"}
        </button>
        {error ? <p className="error-callout">{error}</p> : null}
      </form>

      <section className="panel compact-panel">
        <h2 className="section-title">Quick access</h2>
        <p className="muted">
          Right-click any link on the page and choose <strong>Inspect with Band8</strong>.
        </p>
        <p className="muted small">
          Checked by Band8: {checkedCount} stored link {checkedCount === 1 ? "label" : "labels"}
        </p>
        <button
          className="secondary-button"
          disabled={!lastJobId}
          onClick={handleOpenLastReport}
          type="button"
        >
          Open latest report
        </button>
      </section>
    </main>
  );
}
