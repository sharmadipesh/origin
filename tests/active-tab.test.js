import test from 'node:test';
import assert from 'node:assert/strict';
import { createActiveTabSession } from '../src/panel/active-tab.js';

function event() {
  const listeners = new Set();
  return {
    addListener: (callback) => listeners.add(callback),
    removeListener: (callback) => listeners.delete(callback),
    emit: (...args) => {
      for (const callback of listeners) callback(...args);
    },
    count: () => listeners.size,
  };
}
function fixture() {
  let active = 7;
  const requests = [];
  const values = [];
  let pending = 0;
  const api = {
    windows: { getCurrent: async () => ({ id: 50 }) },
    tabs: {
      query: async (query) => {
        assert.deepEqual(query, { active: true, windowId: 50 });
        return [{ id: active }];
      },
      onActivated: event(),
      onUpdated: event(),
      onRemoved: event(),
    },
    permissions: { onRemoved: event() },
    storage: { onChanged: event() },
  };
  const session = createActiveTabSession({
    api,
    read: (tabId) => new Promise((resolve, reject) => requests.push({ tabId, resolve, reject })),
    onState: (value) => values.push(value),
    onPending: () => {
      pending++;
    },
    onError: (error) => {
      throw error;
    },
  });
  const settle = async () => {
    await new Promise((resolve) => setImmediate(resolve));
  };
  return {
    api,
    session,
    requests,
    values,
    settle,
    pending: () => pending,
    select: (id) => {
      active = id;
    },
  };
}

test('panel tracks its window active tab and ignores switches in other windows', async () => {
  const f = fixture();
  f.session.start();
  await f.settle();
  assert.equal(f.requests[0].tabId, 7);
  f.requests[0].resolve({ tab: { id: 7 }, enabled: true });
  await f.settle();
  f.api.tabs.onActivated.emit({ tabId: 9, windowId: 99 });
  await f.settle();
  assert.equal(f.requests.length, 1);
  f.select(8);
  f.api.tabs.onActivated.emit({ tabId: 8, windowId: 50 });
  assert.equal(f.pending(), 2);
  await f.settle();
  assert.equal(f.requests[1].tabId, 8);
  f.requests[1].resolve({ tab: { id: 8 }, enabled: false });
  await f.settle();
  assert.equal(f.values.at(-1).tab.id, 8);
  f.session.stop();
});

test('late status from a previous tab cannot overwrite the current tab', async () => {
  const f = fixture();
  f.session.start();
  await f.settle();
  f.select(8);
  f.api.tabs.onActivated.emit({ tabId: 8, windowId: 50 });
  await f.settle();
  f.requests[1].resolve({ tab: { id: 8 }, enabled: false });
  await f.settle();
  f.requests[0].resolve({ tab: { id: 7 }, enabled: true });
  await f.settle();
  assert.deepEqual(
    f.values.map((value) => value.tab.id),
    [8],
  );
  f.session.stop();
});

test('navigation, permission and preference changes refresh the selected tab', async () => {
  const f = fixture();
  f.session.start();
  await f.settle();
  f.requests[0].resolve({ tab: { id: 7 } });
  await f.settle();
  f.api.tabs.onUpdated.emit(8, { url: 'https://other.example' });
  await f.settle();
  assert.equal(f.requests.length, 1);
  f.api.tabs.onUpdated.emit(7, { url: 'https://new.example' });
  await f.settle();
  f.api.permissions.onRemoved.emit({ origins: ['https://*/*'] });
  await f.settle();
  f.api.storage.onChanged.emit({ customHeaders: { newValue: 'x-tenant' } }, 'local');
  await f.settle();
  assert.equal(f.requests.length, 4);
  f.session.stop();
});

test('closing the view removes listeners and ignores in-flight responses', async () => {
  const f = fixture();
  f.session.start();
  await f.settle();
  f.session.stop();
  f.requests[0].resolve({ tab: { id: 7 } });
  await f.settle();
  assert.equal(f.values.length, 0);
  for (const source of [
    f.api.tabs.onActivated,
    f.api.tabs.onUpdated,
    f.api.tabs.onRemoved,
    f.api.permissions.onRemoved,
    f.api.storage.onChanged,
  ])
    assert.equal(source.count(), 0);
});

test('a stale tab query cannot overwrite the current navigation listener target', async () => {
  const f = fixture();
  const queries = [];
  f.api.tabs.query = () => new Promise((resolve) => queries.push(resolve));
  f.session.start();
  await f.settle();
  f.api.tabs.onActivated.emit({ tabId: 8, windowId: 50 });
  await f.settle();
  queries[1]([{ id: 8 }]);
  await f.settle();
  f.requests[0].resolve({ tab: { id: 8 } });
  await f.settle();
  queries[0]([{ id: 7 }]);
  await f.settle();
  f.api.tabs.onUpdated.emit(8, { url: 'https://active.example' });
  await f.settle();
  assert.equal(queries.length, 3, 'active tab navigation must still refresh after a stale query');
  f.session.stop();
});

test('a document title change refreshes the panel title', async () => {
  const f = fixture();
  f.session.start();
  await f.settle();
  f.requests[0].resolve({ tab: { id: 7 } });
  await f.settle();
  f.api.tabs.onUpdated.emit(7, { title: 'New document title' });
  await f.settle();
  assert.equal(f.requests.length, 2);
  f.session.stop();
});
