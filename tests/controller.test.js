import test from 'node:test';
import assert from 'node:assert/strict';
import { createController } from '../src/background/controller.js';

function fixture() {
  let rules = [];
  let settings = {};
  let permitted = true;
  let fail = false;
  const tabs = new Map([
    [7, { id: 7, url: 'http://localhost:3000/', title: 'Local app' }],
    [8, { id: 8, url: 'http://localhost:3000/' }],
  ]);
  const badges = new Map();
  const api = {
    tabs: {
      get: async (id) => {
        if (!tabs.has(id)) throw Error('No tab');
        return { ...tabs.get(id) };
      },
    },
    permissions: { contains: async () => permitted },
    storage: {
      local: {
        get: async () => settings,
        set: async (value) => {
          settings = { ...settings, ...value };
        },
      },
    },
    declarativeNetRequest: {
      getSessionRules: async () => structuredClone(rules),
      updateSessionRules: async ({ removeRuleIds = [], addRules = [] }) => {
        if (fail) throw Error('Rule limit reached');
        rules = [...rules.filter((r) => !removeRuleIds.includes(r.id)), ...addRules];
      },
    },
    action: {
      setBadgeText: async ({ tabId, text }) => badges.set(tabId, text),
      setBadgeBackgroundColor: async () => {},
      setBadgeTextColor: async () => {},
      setTitle: async () => {},
    },
  };
  return {
    controller: createController(api),
    api,
    tabs,
    badges,
    rules: () => rules,
    revoke: () => {
      permitted = false;
    },
    fail: () => {
      fail = true;
    },
  };
}

test('enable, service-worker recreation and disable preserve strict tab isolation', async () => {
  const f = fixture();
  await f.controller.setEnabled(7, true);
  assert.equal((await f.controller.status(7)).enabled, true);
  assert.equal((await f.controller.status(8)).enabled, false);
  assert.equal(f.rules().length, 1);
  const restarted = createController(f.api);
  assert.equal((await restarted.status(7)).enabled, true);
  await restarted.setEnabled(7, false);
  assert.equal(f.rules().length, 0);
  assert.equal(f.badges.get(7), '');
});

test('same-origin navigation keeps activation, cross-origin navigation removes it', async () => {
  const f = fixture();
  await f.controller.setEnabled(7, true);
  await f.controller.onNavigation(7, 'http://localhost:3000/new');
  assert.equal(f.rules().length, 1);
  await f.controller.onNavigation(7, 'https://example.com/');
  assert.equal(f.rules().length, 0);
});

test('tab closure, stale rules and revoked permissions clean up', async () => {
  const f = fixture();
  await f.controller.setEnabled(7, true);
  f.tabs.delete(7);
  await f.controller.reconcile();
  assert.equal(f.rules().length, 0);
  await f.controller.setEnabled(8, true);
  f.revoke();
  await f.controller.reconcile();
  assert.equal(f.rules().length, 0);
  await assert.rejects(f.controller.setEnabled(8, true), /access/);
});

test('failed rule installation does not report success', async () => {
  const f = fixture();
  f.fail();
  await assert.rejects(f.controller.setEnabled(7, true), /Rule limit/);
  assert.equal((await f.controller.status(7)).enabled, false);
});

test('concurrent toggles serialize and leave the final requested state', async () => {
  const f = fixture();
  await Promise.all([
    f.controller.setEnabled(7, true),
    f.controller.setEnabled(7, false),
    f.controller.setEnabled(8, true),
  ]);
  assert.deepEqual(
    f.rules().map((r) => r.condition.tabIds[0]),
    [8],
  );
});

test('header preferences update enabled rules without changing tab origins', async () => {
  const f = fixture();
  await f.controller.setEnabled(7, true);
  await f.controller.saveHeaders('X-Tenant-ID');
  const state = await f.controller.status(7);
  assert.equal(state.customHeaders, 'x-tenant-id');
  assert.equal(state.origin, 'http://localhost:3000');
  assert.ok(
    f
      .rules()[0]
      .action.responseHeaders.find((h) => h.header === 'access-control-allow-headers')
      .value.includes('x-tenant-id'),
  );
  await assert.rejects(f.controller.saveHeaders('invalid:name'), /valid HTTP/);
});
