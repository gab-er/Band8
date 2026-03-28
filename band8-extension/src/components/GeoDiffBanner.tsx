import type { GeoDiffReport } from "@/types";

type GeoDiffBannerProps = {
  geoDiff: GeoDiffReport | null;
};

export function GeoDiffBanner({ geoDiff }: GeoDiffBannerProps) {
  const hasVariance = geoDiff?.geoVarianceDetected ?? false;

  return (
    <section className={`panel geo-banner ${hasVariance ? "geo-banner-alert" : "geo-banner-calm"}`}>
      <p className="eyebrow">Geo analysis</p>
      <h2 className="section-title">
        {hasVariance ? "Geo-fenced behavior detected" : "No meaningful geo-based differences found"}
      </h2>
      <p className="muted">
        {geoDiff?.comparisonSummary ||
          "phishCentral compared the page behavior across the selected TinyFish regions."}
      </p>
      {geoDiff?.varianceReasons.length ? (
        <ul className="list compact-list">
          {geoDiff.varianceReasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
