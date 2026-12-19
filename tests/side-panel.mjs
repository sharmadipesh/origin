import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

// Native side-panel contents use an "other" Chrome target, not a browser tab.
process.env.PW_CHROMIUM_ATTACH_TO_OTHER = '1';
const temporary = await mkdtemp(join(tmpdir(), 'origin-side-panel-'));
await mkdir('.artifacts', { recursive: true });
let context;
const results = [];
const check = async (name, fn) => {
  await fn();
  results.push(name);
  console.log(`✓ ${name}`);
};
const server = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html');
  const title = req.url.includes('two')
    ? 'Second development tab'
    : req.url.includes('other-window')
      ? 'Another window'
      : 'First development tab';
  res.end(`<!doctype html><title>${title}</title><h1>${title}</h1>`);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}`;
try {
  const extension = join(temporary, 'extension');
  await cp(resolve('dist'), extension, { recursive: true });
  const manifest = JSON.parse(await readFile(join(extension, 'manifest.json'), 'utf8'));
  manifest.host_permissions = manifest.optional_host_permissions;
  await writeFile(join(extension, 'manifest.json'), JSON.stringify(manifest));
  context = await chromium.launchPersistentContext(join(temporary, 'profile'), {
    headless: true,
    channel: 'chromium',
    viewport: null,
    args: [
      '--enable-unsafe-extension-debugging',
      '--window-size=1440,1000',
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  const id = new URL(worker.url()).host;
  await until(
    async () =>
      (await worker.evaluate(() => chrome.sidePanel.getPanelBehavior())).openPanelOnActionClick ===
      true,
  );
  await worker.evaluate(() => {
    globalThis.panelEvents = [];
    chrome.sidePanel.onOpened.addListener((info) =>
      globalThis.panelEvents.push({ type: 'opened', ...info }),
    );
    chrome.sidePanel.onClosed.addListener((info) =>
      globalThis.panelEvents.push({ type: 'closed', ...info }),
    );
  });
  const ids = await worker.evaluate(async (url) => {
    const first = await chrome.tabs.create({ url: url + '/one' });
    const second = await chrome.tabs.create({ url: url + '/two', active: false });
    return { first: first.id, second: second.id, windowId: first.windowId };
  }, url);
  await until(() => Promise.resolve(context.pages().some((page) => page.url() === `${url}/one`)));
  const app = context.pages().find((page) => page.url() === `${url}/one`);
  await app.waitForLoadState();
  const appCdp = await context.newCDPSession(app);
  const browserCdp = await context.browser().newBrowserCDPSession();
  const { targetInfos } = await browserCdp.send('Target.getTargets', {
    filter: [{ type: 'tab', exclude: false }],
  });
  const targetInfo = targetInfos.find((target) => target.url === `${url}/one`);
  if (!targetInfo) throw Error('Chrome did not expose the app tab target');
  const trigger = () =>
    browserCdp.send('Extensions.triggerAction', { id, targetId: targetInfo.targetId });
  const closedCount = () =>
    worker.evaluate(() => globalThis.panelEvents.filter((item) => item.type === 'closed').length);
  const panelPage = async () => {
    await until(() =>
      Promise.resolve(
        context.pages().some((page) => page.url().endsWith('/sidepanel.html') && !page.isClosed()),
      ),
    );
    return context
      .pages()
      .filter((page) => page.url().endsWith('/sidepanel.html') && !page.isClosed())
      .at(-1);
  };
  let panel;
  await check('the toolbar action opens a native side panel with no popup configured', async () => {
    assert.equal(manifest.action.default_popup, undefined);
    await trigger();
    panel = await panelPage();
    await panel.locator('.tab-title').filter({ hasText: 'First development tab' }).waitFor();
    assert.ok(
      (await worker.evaluate(() => globalThis.panelEvents)).some((item) => item.type === 'opened'),
    );
  });
  const toggle = () => panel.getByRole('switch', { name: 'CORS handling for this tab' });
  await check('the panel enables CORS only on the selected web tab', async () => {
    // Reproduce a reload while the permission promise is still settling.
    await panel.evaluate(() => {
      const original = chrome.permissions.request.bind(chrome.permissions);
      globalThis.originalPermissionRequest = original;
      chrome.permissions.request = (options) =>
        original(options).then(
          (granted) => new Promise((resolve) => setTimeout(() => resolve(granted), 300)),
        );
    });
    await toggle().click();
    await worker.evaluate((tabId) => chrome.tabs.reload(tabId), ids.first);
    await until(async () => (await toggle().getAttribute('aria-checked')) === 'true');
    await panel.evaluate(() => {
      chrome.permissions.request = globalThis.originalPermissionRequest;
    });
    const rules = await worker.evaluate(() => chrome.declarativeNetRequest.getSessionRules());
    assert.deepEqual(
      rules.map((rule) => rule.condition.tabIds),
      [[ids.first]],
    );
  });
  await check(
    'focusing the toggle cannot horizontally scroll the decorative control card',
    async () => {
      const layout = await panel.locator('.control-card').evaluate((card) => ({
        scrollLeft: card.scrollLeft,
        cardX: card.getBoundingClientRect().x,
        titleX: card.querySelector('h2').getBoundingClientRect().x,
      }));
      assert.equal(layout.scrollLeft, 0, JSON.stringify(layout));
      assert.ok(layout.titleX >= layout.cardX, JSON.stringify(layout));
    },
  );
  await panel.screenshot({ path: '.artifacts/native-side-panel.png', animations: 'disabled' });
  await check(
    'a persistent panel follows tab switches and restores each tab activation',
    async () => {
      await worker.evaluate((tabId) => chrome.tabs.update(tabId, { active: true }), ids.second);
      await panel.locator('.tab-title').filter({ hasText: 'Second development tab' }).waitFor();
      assert.equal(await toggle().getAttribute('aria-checked'), 'false');
      await worker.evaluate((tabId) => chrome.tabs.update(tabId, { active: true }), ids.first);
      await panel.locator('.tab-title').filter({ hasText: 'First development tab' }).waitFor();
      await until(async () => (await toggle().getAttribute('aria-checked')) === 'true');
    },
  );
  await check('focusing another browser window does not retarget this panel', async () => {
    const otherWindow = await worker.evaluate(
      async (url) => (await chrome.windows.create({ url, focused: true })).id,
      `${url}/other-window`,
    );
    assert.ok(
      await panel.locator('.tab-title').filter({ hasText: 'First development tab' }).isVisible(),
    );
    await worker.evaluate((windowId) => chrome.windows.remove(windowId), otherWindow);
  });
  await check('the in-panel close button closes Chrome UI and keeps CORS enabled', async () => {
    const before = await closedCount();
    await panel.getByRole('button', { name: 'Close side panel', exact: true }).click();
    await until(async () => (await closedCount()) > before);
    const rules = await worker.evaluate(() => chrome.declarativeNetRequest.getSessionRules());
    assert.deepEqual(
      rules.map((rule) => rule.condition.tabIds),
      [[ids.first]],
    );
  });
  await check('reopening retains the tab setting and visible interactive content', async () => {
    await trigger();
    panel = await panelPage();
    await until(async () => (await toggle().getAttribute('aria-checked')) === 'true');
    await until(
      async () =>
        (await panel
          .locator('.app-shell')
          .evaluate((element) => getComputedStyle(element).opacity)) === '1',
    );
  });
  await check('clicking the toolbar icon again closes the native panel', async () => {
    const before = await closedCount();
    await trigger();
    await until(async () => (await closedCount()) > before);
  });
  await check('Escape closes the panel while preserving the enabled tab', async () => {
    await trigger();
    panel = await panelPage();
    await until(async () => (await toggle().getAttribute('aria-checked')) === 'true');
    const before = await closedCount();
    await panel.keyboard.press('Escape');
    await until(async () => (await closedCount()) > before);
    assert.equal(
      (await worker.evaluate(() => chrome.declarativeNetRequest.getSessionRules())).length,
      1,
    );
  });

  // Fresh-install metadata is tested with the exact production permission manifest.
  await context.close();
  delete manifest.host_permissions;
  await writeFile(join(extension, 'manifest.json'), JSON.stringify(manifest));
  context = await chromium.launchPersistentContext(join(temporary, 'first-use-profile'), {
    headless: true,
    channel: 'chromium',
    viewport: null,
    args: [
      '--enable-unsafe-extension-debugging',
      '--window-size=1440,1000',
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  const freshWorker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  const freshId = new URL(freshWorker.url()).host;
  await until(
    async () =>
      (await freshWorker.evaluate(() => chrome.sidePanel.getPanelBehavior()))
        .openPanelOnActionClick,
  );
  const freshTabs = await freshWorker.evaluate(async (url) => {
    const first = await chrome.tabs.create({ url: url + '/one' });
    const second = await chrome.tabs.create({ url: url + '/two', active: false });
    return { first: first.id, second: second.id };
  }, url);
  const freshBrowserCdp = await context.browser().newBrowserCDPSession();
  const freshTargets = await freshBrowserCdp.send('Target.getTargets', {
    filter: [{ type: 'tab', exclude: false }],
  });
  const freshTarget = freshTargets.targetInfos.find((target) => target.url === `${url}/one`);
  await check('a first-use panel offers website access without pregranted API hosts', async () => {
    await freshBrowserCdp.send('Extensions.triggerAction', {
      id: freshId,
      targetId: freshTarget.targetId,
    });
    panel = await panelPage();
    await panel.getByRole('button', { name: 'Allow website access', exact: true }).waitFor();
    assert.equal(
      await freshWorker.evaluate(() =>
        chrome.permissions.contains({ origins: ['http://*/*', 'https://*/*'] }),
      ),
      false,
    );
  });
  await check(
    'a fresh tab offers an explicit website-access action rather than a stuck toggle',
    async () => {
      await freshWorker.evaluate(
        (tabId) => chrome.tabs.update(tabId, { active: true }),
        freshTabs.second,
      );
      await panel.getByRole('button', { name: 'Allow website access', exact: true }).waitFor();
      assert.equal(
        (await freshWorker.evaluate(() => chrome.declarativeNetRequest.getSessionRules())).length,
        0,
      );
    },
  );
  await writeFile(
    '.artifacts/side-panel-results.json',
    JSON.stringify({ browserVersion: context.browser().version(), results }, null, 2),
  );
  console.log(`\n${results.length} native side-panel checks passed.`);
} finally {
  await context?.close();
  server.close();
  await rm(temporary, { recursive: true, force: true });
}
async function until(read) {
  const end = Date.now() + 10000;
  while (Date.now() < end) {
    if (await read()) return;
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  throw Error('Timed out waiting for native side panel state');
}
