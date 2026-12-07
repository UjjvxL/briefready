const origin = "https://briefready-eta.vercel.app";
const capturePage = origin + "/capture";
const menuId = "briefready-selection";
const limit = 12000;

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: menuId,
    title: "Send selection to BriefReady",
    contexts: ["selection"],
    documentUrlPatterns: ["http://*/*", "https://*/*"],
  });
});

async function sendSelection(info) {
  const selection = info.selectionText?.trim().slice(0, limit);
  if (info.menuItemId !== menuId || !selection) return;

  const tab = await chrome.tabs.create({ url: capturePage });
  let delivered = false;
  const deliver = async (id, change) => {
    if (delivered || id !== tab.id || change.status !== "complete") return;
    delivered = true;
    chrome.tabs.onUpdated.removeListener(deliver);
    clearTimeout(timeout);
    try {
      await chrome.scripting.executeScript({
        target: { tabId: id },
        args: [origin, selection],
        func: (expectedOrigin, text) => {
          if (location.origin !== expectedOrigin || location.pathname !== "/capture") return;
          sessionStorage.setItem("briefready-capture-selection", JSON.stringify({
            text, expires: Date.now() + 30 * 60 * 1000,
          }));
          window.dispatchEvent(new Event("briefready-capture-ready"));
        },
      });
    } catch {
      // The review page also accepts a manual paste if the browser blocks injection.
    }
  };
  const timeout = setTimeout(() => chrome.tabs.onUpdated.removeListener(deliver), 15000);
  chrome.tabs.onUpdated.addListener(deliver);
  try {
    // A cached page may have finished while Chrome was opening the tab.
    const current = await chrome.tabs.get(tab.id);
    if (current.status === "complete") await deliver(tab.id, { status: "complete" });
  } catch {
    clearTimeout(timeout);
    chrome.tabs.onUpdated.removeListener(deliver);
  }
}

chrome.contextMenus.onClicked.addListener(sendSelection);
