import { HOST_ACCESS, normalizeHeaders } from '../shared/rules.js';

export const isExtension = !!globalThis.chrome?.runtime?.id;

async function send(type, payload = {}) {
  const result = await chrome.runtime.sendMessage({ type, ...payload });
  if (!result?.ok)
    throw new Error(
      result?.error ||
        'Origin could not reach its background worker. Reload the extension and try again.',
    );
  return result.data;
}

const previewKey = 'origin-preview';
function previewState() {
  let saved = {};
  try {
    saved = JSON.parse(sessionStorage.getItem(previewKey) || '{}');
  } catch {
    /* Reset malformed preview data. */
  }
  return {
    tab: { id: 1, url: 'http://localhost:3000', title: 'Local development' },
    origin: 'http://localhost:3000',
    supported: true,
    enabled: !!saved.enabled,
    hasAccess: true,
    customHeaders: saved.customHeaders || '',
    activeCount: saved.enabled ? 1 : 0,
  };
}
function savePreview(patch) {
  const state = { ...previewState(), ...patch };
  sessionStorage.setItem(previewKey, JSON.stringify(state));
  return previewState();
}

export const client = {
  async init() {
    if (!isExtension) return previewState();
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No active tab found. Open a web page and try again.');
    return send('GET_STATUS', { tabId: tab.id });
  },
  async status(tabId) {
    return isExtension ? send('GET_STATUS', { tabId }) : previewState();
  },
  async setEnabled(tabId, enabled) {
    if (!isExtension) return savePreview({ enabled });
    // permissions.request is called directly from the user's click, before any await.
    if (enabled) {
      const granted = await chrome.permissions.request({ origins: HOST_ACCESS });
      if (!granted)
        throw new Error(
          'Website access was not granted. Origin needs access to API responses to modify their CORS headers. You can try again anytime.',
        );
    }
    return send('SET_ENABLED', { tabId, enabled });
  },
  async saveHeaders(headers) {
    if (isExtension) return send('SAVE_HEADERS', { headers });
    normalizeHeaders(headers);
    return savePreview({
      customHeaders: headers.trim() ? normalizeHeaders(headers).join(', ') : '',
    });
  },
  requestWebsiteAccess() {
    return isExtension
      ? chrome.permissions.request({ origins: HOST_ACCESS })
      : Promise.resolve(true);
  },
  async closePanel() {
    if (!isExtension) return;
    const owner = await chrome.windows.getCurrent();
    await chrome.sidePanel.close({ windowId: owner.id });
  },
  async reload(tabId) {
    if (isExtension) await send('RELOAD_TAB', { tabId });
  },
};
