import { countRedirects } from "@/lib/heuristics";
import type { GeoDiffReport, GeoInspectionResult, SupportedCountry } from "@/lib/types";

export const DEFAULT_MULTI_LOCATION_COUNTRIES: SupportedCountry[] = ["US", "GB", "JP", "AU"];

function normalizeText(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function uniqueValues(values: Array<string | null | undefined>) {
  return Array.from(new Set(values.map((value) => normalizeText(value)).filter(Boolean)));
}

function classifyContent(result: GeoInspectionResult) {
  const text = normalizeText(`${result.pageTitle ?? ""} ${result.visibleTextSummary ?? ""}`);

  if (result.requestedCredentials || text.includes("sign in") || text.includes("login")) {
    return "credential-flow";
  }

  if (result.requestedPayment || text.includes("payment") || text.includes("invoice")) {
    return "payment-flow";
  }

  if (result.requestedPermissions || text.includes("notification") || text.includes("permission")) {
    return "permission-flow";
  }

  return "neutral";
}

export function analyzeGeoVariance(results: GeoInspectionResult[]): GeoDiffReport {
  const successfulResults = results.filter((result) => result.status === "completed");
  const countriesCompared = successfulResults.map((result) => result.country);

  if (successfulResults.length < 2) {
    return {
      geoVarianceDetected: false,
      varianceReasons: [],
      countriesCompared,
      suspiciousCountries: [],
      comparisonSummary:
        "phishCentral needs at least two successful regional inspections before it can compare geo-based behavior.",
    };
  }

  const varianceReasons: string[] = [];
  const suspiciousCountries = new Set<SupportedCountry>();

  const uniqueFinalUrls = uniqueValues(successfulResults.map((result) => result.finalUrl));
  if (uniqueFinalUrls.length > 1) {
    varianceReasons.push("Different final destinations were observed by geography.");
    successfulResults.forEach((result) => {
      if (normalizeText(result.finalUrl) !== uniqueFinalUrls[0]) {
        suspiciousCountries.add(result.country);
      }
    });
  }

  const credentialCountries = successfulResults
    .filter((result) => result.requestedCredentials)
    .map((result) => result.country);
  if (credentialCountries.length > 0 && credentialCountries.length < successfulResults.length) {
    varianceReasons.push(
      `Credential prompts appeared only in ${credentialCountries.join(" and ")}.`,
    );
    credentialCountries.forEach((country) => suspiciousCountries.add(country));
  }

  const paymentCountries = successfulResults
    .filter((result) => result.requestedPayment)
    .map((result) => result.country);
  if (paymentCountries.length > 0 && paymentCountries.length < successfulResults.length) {
    varianceReasons.push(`Payment prompts appeared only in ${paymentCountries.join(" and ")}.`);
    paymentCountries.forEach((country) => suspiciousCountries.add(country));
  }

  const permissionCountries = successfulResults
    .filter((result) => result.requestedPermissions)
    .map((result) => result.country);
  if (permissionCountries.length > 0 && permissionCountries.length < successfulResults.length) {
    varianceReasons.push(
      `Browser permission requests appeared only in ${permissionCountries.join(" and ")}.`,
    );
    permissionCountries.forEach((country) => suspiciousCountries.add(country));
  }

  const uniqueTitles = uniqueValues(successfulResults.map((result) => result.pageTitle));
  if (uniqueTitles.length > 1) {
    varianceReasons.push("Page titles differed meaningfully across inspected regions.");
  }

  const contentClasses = Array.from(new Set(successfulResults.map(classifyContent)));
  if (contentClasses.length > 1) {
    varianceReasons.push("The page exposed different content flows depending on the region.");
    successfulResults.forEach((result) => {
      if (classifyContent(result) !== contentClasses[0]) {
        suspiciousCountries.add(result.country);
      }
    });
  }

  const redirectCounts = successfulResults.map((result) =>
    result.redirectCount || countRedirects(result.redirectChain),
  );
  if (Math.max(...redirectCounts) - Math.min(...redirectCounts) >= 2) {
    varianceReasons.push("Redirect depth varied significantly between regions.");
  }

  const geoVarianceDetected = varianceReasons.length > 0;

  return {
    geoVarianceDetected,
    varianceReasons,
    countriesCompared,
    suspiciousCountries: Array.from(suspiciousCountries),
    comparisonSummary: geoVarianceDetected
      ? "The page behaved differently depending on where it was opened. That can indicate cloaking or geo-fenced evasion, although regional variation alone is not proof of maliciousness."
      : "No meaningful geo-based differences were found across the inspected regions.",
  };
}
