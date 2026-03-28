import { upsertLinkBadge } from "@/content/linkLabels";
import { getInspectionIndex } from "@/lib/storage";
import { normalizeUrl } from "@/lib/url";

async function annotateLinks() {
  const inspectionIndex = await getInspectionIndex();
  const anchors = Array.from(document.querySelectorAll("a[href]"));

  for (const anchor of anchors) {
    if (!(anchor instanceof HTMLAnchorElement)) {
      continue;
    }

    const normalized = normalizeUrl(anchor.href);

    if (!normalized) {
      continue;
    }

    const record = inspectionIndex[normalized];

    if (record) {
      upsertLinkBadge(anchor, record);
    }
  }
}

void annotateLinks();

const observer = new MutationObserver(() => {
  void annotateLinks();
});

observer.observe(document.documentElement, {
  childList: true,
  subtree: true,
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local" || !changes["phishcentral:inspection-results"]) {
    return;
  }

  void annotateLinks();
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "phishcentral:refresh-badges") {
    void annotateLinks();
  }
});
