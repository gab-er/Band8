import type {
  FlowAnalysisReport,
  GeoDiffReport,
  GeoInspectionResult,
  HeuristicFindings,
  SynthesizedExplanation,
  TinyFishFindings,
} from "@/lib/types";

type SynthesisPayload = {
  inputUrl: string;
  normalizedUrl: string;
  finalUrl: string | null;
  heuristics: HeuristicFindings;
  tinyfishFindings: TinyFishFindings;
  analyzeFlow: boolean;
  flowAnalysis?: FlowAnalysisReport | null;
  multiLocation: boolean;
  geoResults?: GeoInspectionResult[] | null;
  geoDiff?: GeoDiffReport | null;
};

const RESPONSE_SCHEMA = {
  name: "phishcentral_risk_report",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      verdict: {
        type: "string",
        enum: ["Safe", "Suspicious", "High Risk"],
      },
      confidence: {
        type: "string",
        enum: ["Low", "Medium", "High"],
      },
      summary: {
        type: "string",
      },
      reasons: {
        type: "array",
        items: {
          type: "string",
        },
      },
    },
    required: ["verdict", "confidence", "summary", "reasons"],
  },
} as const;

const FLOW_RESPONSE_SCHEMA = {
  name: "phishcentral_flow_report",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      summary: {
        type: "string",
      },
      findings: {
        type: "array",
        items: {
          type: "string",
        },
      },
      recommendation: {
        type: ["string", "null"],
      },
    },
    required: ["summary", "findings", "recommendation"],
  },
} as const;

function buildDeterministicReasons(payload: SynthesisPayload): string[] {
  const reasons: string[] = [];
  const { heuristics, tinyfishFindings } = payload;

  if (heuristics.isShortener) {
    reasons.push("The submitted URL uses a shortening service that obscures the destination.");
  }

  if (heuristics.hasSuspiciousTld) {
    reasons.push("The domain uses a TLD that is frequently abused in phishing campaigns.");
  }

  if (heuristics.brandDomainMismatch) {
    reasons.push("Brand-like messaging appears inconsistent with the actual destination domain.");
  }

  if (heuristics.redirectCount > 1) {
    reasons.push(`The page redirected ${heuristics.redirectCount} times before settling.`);
  }

  if (tinyfishFindings.requestedCredentials || heuristics.hasLoginForm) {
    reasons.push("The page asks for credentials or presents a sign-in flow.");
  }

  if (tinyfishFindings.requestedPayment || heuristics.hasPaymentPrompt) {
    reasons.push("The page requests payment details or references a financial prompt.");
  }

  if (tinyfishFindings.requestedPermissions || heuristics.suspiciousPermissions) {
    reasons.push("The page attempts to obtain browser permissions such as notifications.");
  }

  if (tinyfishFindings.urgentLanguageIndicators.length > 0 || heuristics.urgencyLanguage) {
    reasons.push("Urgent or pressure-based language was observed in the page content.");
  }

  if (payload.multiLocation && payload.geoDiff?.geoVarianceDetected) {
    reasons.push("The page behaved differently across inspected regions, which can indicate cloaking or geo-fenced evasion.");
    reasons.push(...payload.geoDiff.varianceReasons);
  }

  if (payload.analyzeFlow && payload.flowAnalysis) {
    reasons.push(payload.flowAnalysis.summary);
    reasons.push(...payload.flowAnalysis.findings);
  }

  if (reasons.length === 0) {
    reasons.push("phishCentral did not observe strong phishing indicators during this read-only inspection.");
  }

  return reasons;
}

function scorePayload(payload: SynthesisPayload): number {
  let score = payload.heuristics.initialRiskScore;

  if (payload.tinyfishFindings.requestedCredentials) score += 28;
  if (payload.tinyfishFindings.requestedPayment) score += 28;
  if (payload.tinyfishFindings.requestedPermissions) score += 14;
  if (payload.tinyfishFindings.urgentLanguageIndicators.length > 0) score += 10;
  if (payload.tinyfishFindings.redirectChain.length > 2) score += 8;
  if (payload.analyzeFlow && payload.flowAnalysis?.firstSuspiciousStepIndex !== null) score += 14;
  if (payload.analyzeFlow && payload.flowAnalysis?.overallRisk === "High Risk") score += 16;
  if (payload.analyzeFlow && payload.flowAnalysis?.overallRisk === "Suspicious") score += 8;
  if (payload.multiLocation && payload.geoDiff?.geoVarianceDetected) score += 12;
  if (payload.multiLocation && (payload.geoDiff?.suspiciousCountries.length ?? 0) >= 2) score += 8;

  return Math.min(score, 100);
}

function buildFallbackSummary(score: number, reasons: string[], payload: SynthesisPayload) {
  if (payload.analyzeFlow && payload.flowAnalysis) {
    return payload.flowAnalysis.summary;
  }

  if (payload.multiLocation && payload.geoDiff?.geoVarianceDetected) {
    return `phishCentral observed geo-based variance during the remote inspection. ${reasons[0]}`;
  }

  if (score >= 70) {
    return `Multiple high-confidence phishing indicators were observed. ${reasons[0]}`;
  }

  if (score >= 35) {
    return `The inspection surfaced enough warning signs to treat this link cautiously. ${reasons[0]}`;
  }

  return `The inspection did not uncover strong signs of phishing, but the result remains advisory. ${reasons[0]}`;
}

function fallbackSynthesis(payload: SynthesisPayload): SynthesizedExplanation {
  const reasons = buildDeterministicReasons(payload);
  const score = scorePayload(payload);
  const signalCount = reasons.length;

  return {
    verdict: score >= 70 ? "High Risk" : score >= 35 ? "Suspicious" : "Safe",
    confidence: score >= 70 || signalCount >= 4 ? "High" : score >= 35 ? "Medium" : "Low",
    summary: buildFallbackSummary(score, reasons, payload),
    reasons,
  };
}

function extractOutputText(data: Record<string, unknown>): string | null {
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text;
  }

  if (!Array.isArray(data.output)) {
    return null;
  }

  const fragments = data.output
    .flatMap((item) => {
      if (!item || typeof item !== "object" || !Array.isArray((item as { content?: unknown }).content)) {
        return [];
      }

      return (item as { content: unknown[] }).content
        .flatMap((contentItem) => {
          if (!contentItem || typeof contentItem !== "object") {
            return [];
          }

          if (typeof (contentItem as { text?: unknown }).text === "string") {
            return [(contentItem as { text: string }).text];
          }

          return [];
        })
        .filter(Boolean);
    })
    .join("");

  return fragments || null;
}

export async function enhanceFlowNarrative(
  flowAnalysis: FlowAnalysisReport,
  context: {
    normalizedUrl: string;
    heuristics: HeuristicFindings;
    tinyfishFindings: TinyFishFindings;
  },
) {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return {
      summary: flowAnalysis.summary,
      findings: flowAnalysis.findings,
      recommendation: flowAnalysis.recommendation ?? null,
    };
  }

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        temperature: 0,
        input: [
          {
            role: "system",
            content: [
              {
                type: "input_text",
                text:
                  "You improve phishCentral's rule-based flow-analysis explanation. Keep the output grounded in the provided step evidence. Output valid JSON only.",
              },
            ],
          },
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: JSON.stringify(
                  {
                    flowAnalysis,
                    context,
                  },
                  null,
                  2,
                ),
              },
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            ...FLOW_RESPONSE_SCHEMA,
          },
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI flow enhancement failed with ${response.status}.`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    const outputText = extractOutputText(data);

    if (!outputText) {
      throw new Error("OpenAI returned an empty flow response.");
    }

    const parsed = JSON.parse(outputText) as {
      summary?: unknown;
      findings?: unknown;
      recommendation?: unknown;
    };

    return {
      summary:
        typeof parsed.summary === "string" && parsed.summary.trim()
          ? parsed.summary
          : flowAnalysis.summary,
      findings: Array.isArray(parsed.findings)
        ? parsed.findings.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        : flowAnalysis.findings,
      recommendation:
        typeof parsed.recommendation === "string" || parsed.recommendation === null
          ? parsed.recommendation
          : flowAnalysis.recommendation ?? null,
    };
  } catch {
    return {
      summary: flowAnalysis.summary,
      findings: flowAnalysis.findings,
      recommendation: flowAnalysis.recommendation ?? null,
    };
  }
}

export async function synthesizeRiskReport(
  payload: SynthesisPayload,
): Promise<SynthesizedExplanation> {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return fallbackSynthesis(payload);
  }

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        temperature: 0,
        input: [
          {
            role: "system",
            content: [
              {
                type: "input_text",
                text:
                  "You are a phishing-risk analyst for phishCentral. Use the structured signals exactly as provided. Treat geo-based differences as an evasion signal, not proof by itself. Treat multi-step flow progression as one signal that can reveal when a harmless-looking journey becomes a phishing flow. Never claim certainty when evidence is mixed. Output valid JSON only.",
              },
            ],
          },
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: JSON.stringify(payload, null, 2),
              },
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            ...RESPONSE_SCHEMA,
          },
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI synthesis failed with ${response.status}.`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    const outputText = extractOutputText(data);

    if (!outputText) {
      throw new Error("OpenAI returned an empty response.");
    }

    const parsed = JSON.parse(outputText) as SynthesizedExplanation;

    if (
      !parsed ||
      !["Safe", "Suspicious", "High Risk"].includes(parsed.verdict) ||
      !["Low", "Medium", "High"].includes(parsed.confidence) ||
      typeof parsed.summary !== "string" ||
      !Array.isArray(parsed.reasons)
    ) {
      throw new Error("OpenAI response shape was invalid.");
    }

    return {
      ...parsed,
      reasons: parsed.reasons.filter((reason): reason is string => typeof reason === "string"),
    };
  } catch {
    return fallbackSynthesis(payload);
  }
}
