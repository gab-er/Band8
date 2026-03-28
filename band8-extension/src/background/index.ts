const MENU_ID = "band8.inspect-link";

async function ensureContextMenu() {
  try {
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({
        id: MENU_ID,
        title: "Inspect with Band8",
        contexts: ["link"],
      });
    });
  } catch (error) {
    console.error("Band8 failed to create the context menu", error);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void ensureContextMenu();
});

chrome.runtime.onStartup.addListener(() => {
  void ensureContextMenu();
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId !== MENU_ID || !info.linkUrl) {
    return;
  }

  const resultsUrl = chrome.runtime.getURL(
    `results.html?${new URLSearchParams({
      url: info.linkUrl,
    }).toString()}`,
  );

  void chrome.tabs.create({ url: resultsUrl });
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local" || !changes["band8:inspection-results"]) {
    return;
  }

  void chrome.tabs.query({}).then((tabs) => {
    tabs.forEach((tab) => {
      if (!tab.id) {
        return;
      }

      void chrome.tabs.sendMessage(tab.id, {
        type: "band8:refresh-badges",
      }).catch(() => undefined);
    });
  });
});
