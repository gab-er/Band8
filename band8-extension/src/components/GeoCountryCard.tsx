import type { GeoInspectionResult } from "@/types";

type GeoCountryCardProps = {
  result: GeoInspectionResult;
};

export function GeoCountryCard({ result }: GeoCountryCardProps) {
  return (
    <article className="subpanel geo-card">
      <div className="geo-card-header">
        <div>
          <p className="eyebrow">{result.country}</p>
          <h3>{result.pageTitle || "Remote page snapshot"}</h3>
        </div>
        <div className={`status-badge status-${result.status === "cancelled" ? "failed" : result.status}`}>
          {result.status}
        </div>
      </div>

      <div className="geo-shot">
        {result.screenshotBase64 ? (
          <img alt={`${result.country} replay snapshot`} src={result.screenshotBase64} />
        ) : (
          <div className="stream-placeholder">
            TinyFish did not return a snapshot for this region.
          </div>
        )}
      </div>

      <div className="detail-row">
        <span>Final URL</span>
        <code>{result.finalUrl || "Unavailable"}</code>
      </div>
      <div className="detail-row">
        <span>Redirects</span>
        <code>{result.redirectCount}</code>
      </div>
      <p className="muted block">
        {result.visibleTextSummary || "No content summary was returned for this region."}
      </p>
      {result.reasons.length ? (
        <ul className="list compact-list">
          {result.reasons.map((reason) => (
            <li key={`${result.country}-${reason}`}>{reason}</li>
          ))}
        </ul>
      ) : null}
      {result.error ? <p className="error-callout inline-callout">{result.error}</p> : null}
    </article>
  );
}
