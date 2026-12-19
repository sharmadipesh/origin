import test from 'node:test';
import assert from 'node:assert/strict';

let moduleId = 0;
async function extensionClient(api) {
  globalThis.chrome = api;
  return (await import(`../src/panel/client.js?test=${moduleId++}`)).client;
}

test('denying first-use host access leaves network rules untouched', async () => {
  let sent = false;
  const client = await extensionClient({
    runtime: {
      id: 'test',
      sendMessage: async () => {
        sent = true;
      },
    },
    permissions: { request: async () => false },
  });
  await assert.rejects(client.setEnabled(7, true), /not granted/);
  assert.equal(sent, false);
});

test('host access request starts synchronously from the toggle user gesture', async () => {
  const calls = [];
  const client = await extensionClient({
    runtime: {
      id: 'test',
      sendMessage: async (message) => {
        calls.push(message.type);
        return { ok: true, data: { enabled: true } };
      },
    },
    permissions: {
      request: () => {
        calls.push('permission');
        return Promise.resolve(true);
      },
    },
  });
  const result = client.setEnabled(7, true);
  assert.deepEqual(calls, ['permission']);
  assert.equal((await result).enabled, true);
  assert.deepEqual(calls, ['permission', 'SET_ENABLED']);
});

test('deactivation never asks for website access', async () => {
  const client = await extensionClient({
    runtime: {
      id: 'test',
      sendMessage: async (message) => ({ ok: true, data: { enabled: message.enabled } }),
    },
    permissions: {
      request: async () => {
        throw Error('Must not request access');
      },
    },
  });
  assert.equal((await client.setEnabled(7, false)).enabled, false);
});

test('worker errors reach the panel as useful feedback', async () => {
  const client = await extensionClient({
    runtime: { id: 'test', sendMessage: async () => ({ ok: false, error: 'Rule limit reached' }) },
  });
  await assert.rejects(client.status(7), /Rule limit reached/);
});

test('closing the side panel targets its owner window and leaves CORS rules alone', async () => {
  const calls = [];
  const client = await extensionClient({
    runtime: {
      id: 'test',
      sendMessage: async () => {
        throw Error('Closing must not mutate CORS');
      },
    },
    windows: { getCurrent: async () => ({ id: 50 }) },
    sidePanel: { close: async (options) => calls.push(options) },
  });
  await client.closePanel();
  assert.deepEqual(calls, [{ windowId: 50 }]);
});

test('website access can be requested from a panel click without enabling a tab', async () => {
  let requested = false;
  const client = await extensionClient({
    runtime: {
      id: 'test',
      sendMessage: async () => {
        throw Error('Access alone must not enable CORS');
      },
    },
    permissions: {
      request: (options) => {
        requested = true;
        assert.deepEqual(options.origins, ['http://*/*', 'https://*/*']);
        return Promise.resolve(true);
      },
    },
  });
  const request = client.requestWebsiteAccess();
  assert.equal(requested, true);
  assert.equal(await request, true);
});
