import type { SavedInspectionRecord } from "@/types";

const BADGE_ATTR = "data-phishcentral-badge";
const BADGE_LABELS: Record<SavedInspectionRecord["verdict"], string> = {
  Safe: "phishCentral: Safe",
  Suspicious: "phishCentral: Suspicious",
  "High Risk": "phishCentral: High Risk",
};

function badgeTone(verdict: SavedInspectionRecord["verdict"]) {
  return {
    Safe: {
      background: "rgba(14, 139, 114, 0.12)",
      color: "#0b6b58",
      border: "rgba(14, 139, 114, 0.24)",
    },
    Suspicious: {
      background: "rgba(215, 125, 31, 0.12)",
      color: "#8a5510",
      border: "rgba(215, 125, 31, 0.24)",
    },
    "High Risk": {
      background: "rgba(188, 71, 56, 0.12)",
      color: "#9f2c20",
      border: "rgba(188, 71, 56, 0.25)",
    },
  }[verdict];
}

export function upsertLinkBadge(anchor: HTMLAnchorElement, record: SavedInspectionRecord) {
  const existing = anchor.nextElementSibling;
  const badge =
    existing instanceof HTMLSpanElement && existing.getAttribute(BADGE_ATTR) === "true"
      ? existing
      : document.createElement("span");

  const tone = badgeTone(record.verdict);

  badge.setAttribute(BADGE_ATTR, "true");
  badge.textContent = BADGE_LABELS[record.verdict];
  badge.title = `${record.summary} (${record.confidence} confidence)`;
  badge.style.display = "inline-flex";
  badge.style.marginLeft = "8px";
  badge.style.padding = "2px 8px";
  badge.style.borderRadius = "999px";
  badge.style.fontSize = "11px";
  badge.style.fontWeight = "700";
  badge.style.fontFamily = "Segoe UI, sans-serif";
  badge.style.verticalAlign = "middle";
  badge.style.background = tone.background;
  badge.style.color = tone.color;
  badge.style.border = `1px solid ${tone.border}`;

  if (badge !== existing) {
    anchor.insertAdjacentElement("afterend", badge);
  }
}
