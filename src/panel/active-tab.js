/** One panel follows the selected tab in its own window, never another window. */
export function createActiveTabSession({ api, read, onState, onPending, onError }) {
  let running = false;
  let generation = 0;
  let windowId;
  let windowReady;
  let tabId;

  async function refresh() {
    if (!running) return;
    const request = ++generation;
    onPending();
    try {
      windowReady ??= api.windows.getCurrent().then((window) => {
        windowId = window.id;
      });
      await windowReady;
      if (!running || request !== generation) return;
      const [active] = await api.tabs.query({ active: true, windowId });
      if (!running || request !== generation) return;
      if (!Number.isInteger(active?.id))
        throw new Error('No active tab found. Select a web tab to continue.');
      tabId = active.id;
      const state = await read(tabId);
      if (running && request === generation) onState(state);
    } catch (error) {
      if (running && request === generation) onError(error);
    }
  }

  const activated = (info) => {
    if (windowId === undefined || info.windowId === windowId) refresh();
  };
  const updated = (id, change) => {
    if (id === tabId && (change.url || change.title !== undefined || change.status === 'complete'))
      refresh();
  };
  const removed = (id) => {
    if (id === tabId) refresh();
  };
  const permissionsChanged = () => refresh();
  const preferencesChanged = (changes, area) => {
    if (area === 'local' && changes.customHeaders) refresh();
  };
  const bindings = [
    [api.tabs.onActivated, activated],
    [api.tabs.onUpdated, updated],
    [api.tabs.onRemoved, removed],
    [api.permissions.onRemoved, permissionsChanged],
    [api.storage.onChanged, preferencesChanged],
  ];
  return {
    refresh,
    start() {
      if (running) return;
      running = true;
      for (const [event, listener] of bindings) event.addListener(listener);
      refresh();
    },
    stop() {
      running = false;
      generation++;
      for (const [event, listener] of bindings) event.removeListener(listener);
    },
  };
}
