// Clicking the toolbar icon opens Syllendar in a full tab.
// (A small popup can close while you are picking a file.)
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL("app.html") });
});
