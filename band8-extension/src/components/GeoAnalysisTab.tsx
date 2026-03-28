import { GeoCountryCard } from "@/components/GeoCountryCard";
import { GeoDiffBanner } from "@/components/GeoDiffBanner";
import type { GeoDiffReport, GeoInspectionResult } from "@/types";

type GeoAnalysisTabProps = {
  geoResults: GeoInspectionResult[];
  geoDiff: GeoDiffReport | null;
};

export function GeoAnalysisTab({ geoResults, geoDiff }: GeoAnalysisTabProps) {
  return (
    <section className="geo-analysis-shell">
      <GeoDiffBanner geoDiff={geoDiff} />
      <section className="geo-grid">
        {geoResults.map((result) => (
          <GeoCountryCard key={result.country} result={result} />
        ))}
      </section>
    </section>
  );
}
