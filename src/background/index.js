import { createController } from './controller.js';
import { isSupportedTab } from '../shared/rules.js';

const controller = createController(chrome);
const report = (error) => console.warn('Origin:', error.message);

// Let Chrome own the toolbar toggle and native panel animation.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(report);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Accept commands only from this extension's own pages.
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL('')))
    return false;
  const handle = async () => {
    if (!message || typeof message !== 'object') throw new Error('Invalid request.');
    if (message.type === 'SAVE_HEADERS') return controller.saveHeaders(message.headers);
    if (!Number.isInteger(message.tabId) || message.tabId < 0)
      throw new Error('This tab is unavailable. Reopen Origin.');
    switch (message.type) {
      case 'GET_STATUS':
        return controller.status(message.tabId);
      case 'SET_ENABLED':
        return controller.setEnabled(message.tabId, message.enabled);
      case 'RELOAD_TAB': {
        const tab = await chrome.tabs.get(message.tabId);
        if (!isSupportedTab(tab)) throw new Error('Only regular web pages can be reloaded here.');
        await chrome.tabs.reload(message.tabId, { bypassCache: true });
        return { reloaded: true };
      }
      default:
        throw new Error('Unknown Origin command.');
    }
  };
  handle().then(
    (data) => sendResponse({ ok: true, data }),
    (error) =>
      sendResponse({
        ok: false,
        error: error.message || 'Something went wrong. Please try again.',
      }),
  );
  return true;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  controller.remove(tabId).catch(report);
});
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.url) controller.onNavigation(tabId, change.url).catch(report);
});
chrome.tabs.onReplaced.addListener((_added, removed) => {
  controller.remove(removed).catch(report);
});
chrome.permissions.onRemoved.addListener(() => {
  controller.reconcile().catch(report);
});
chrome.runtime.onInstalled.addListener(() => {
  controller.reconcile().catch(report);
});
chrome.runtime.onStartup.addListener(() => {
  controller.reconcile().catch(report);
});
controller.reconcile().catch(report);
