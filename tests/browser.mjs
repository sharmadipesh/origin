import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { chromium } from '@playwright/test';

const artifacts = resolve('.artifacts');
await mkdir(artifacts, { recursive: true });
const temporary = await mkdtemp(join(tmpdir(), 'origin-browser-'));
let context;
let previewBrowser;
const failures = [];
const results = [];
const check = async (name, fn) => {
  await fn();
  results.push(name);
  console.log(`✓ ${name}`);
};
const appServer = createServer((_req, res) => {
  res.setHeader('Content-Type', 'text/html');
  res.end('<!doctype html><title>Local development</title><h1>Origin test app</h1>');
});
const apiServer = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  // A deliberately wrong CORS policy that must be replaced, not appended to.
  res.setHeader('Access-Control-Allow-Origin', 'https://wrong.example');
  res.setHeader('Access-Control-Expose-Headers', 'location, x-server-header');
  res.setHeader('Location', '/next');
  res.setHeader('X-Server-Header', 'preserved');
  if (req.method === 'OPTIONS') {
    res.statusCode = req.url.startsWith('/rejected') ? 405 : 204;
    res.end();
    return;
  }
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-Request-ID', 'origin-test');
  res.end(
    JSON.stringify({
      ok: true,
      cookie: req.headers.cookie || '',
      authorization: req.headers.authorization || '',
      tenant: req.headers['x-tenant-id'] || '',
      traceparent: req.headers.traceparent || '',
      tracestate: req.headers.tracestate || '',
      baggage: req.headers.baggage || '',
    }),
  );
});
await Promise.all([
  new Promise((r) => appServer.listen(0, '127.0.0.1', r)),
  new Promise((r) => apiServer.listen(0, '127.0.0.1', r)),
]);
const appUrl = `http://127.0.0.1:${appServer.address().port}`;
const apiUrl = `http://127.0.0.1:${apiServer.address().port}`;
try {
  // Only the test manifest pregrants optional host access. Application assets are unchanged.
  // Native Chrome permission prompts are outside Playwright's page automation surface.
  const extension = join(temporary, 'extension');
  await cp(resolve('dist'), extension, { recursive: true });
  const manifest = JSON.parse(await readFile(join(extension, 'manifest.json'), 'utf8'));
  manifest.host_permissions = manifest.optional_host_permissions;
  await writeFile(join(extension, 'manifest.json'), JSON.stringify(manifest));
  context = await chromium.launchPersistentContext(join(temporary, 'profile'), {
    headless: true,
    channel: 'chromium',
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    viewport: { width: 1440, height: 1000 },
  });
  let worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  worker.on('console', (msg) => {
    if (msg.type() === 'error') failures.push(msg.text());
  });
  const extensionId = new URL(worker.url()).host;
  const tabs = await worker.evaluate(
    async ({ appUrl }) => {
      const one = await chrome.tabs.create({ url: appUrl + '/?test=one' });
      const two = await chrome.tabs.create({ url: appUrl + '/?test=two' });
      return [one.id, two.id];
    },
    { appUrl },
  );
  const pages = context.pages().filter((p) => p.url().startsWith(appUrl));
  if (pages.length < 2) await new Promise((r) => setTimeout(r, 300));
  const webPages = context.pages().filter((p) => p.url().startsWith(appUrl));
  const app = webPages.find((p) => p.url().includes('test=one'));
  const other = webPages.find((p) => p.url().includes('test=two'));

  await Promise.all([app.waitForLoadState(), other.waitForLoadState()]);
  const panel = await context.newPage();
  panel.on('pageerror', (error) => failures.push(error.message));
  panel.on('console', (msg) => {
    if (msg.type() === 'error') failures.push(msg.text());
  });
  await panel.setViewportSize({ width: 400, height: 600 });
  // Opening sidepanel.html as a tab needs the side panel's selected-web-tab query semantics.
  await panel.addInitScript(
    ({ id }) => {
      if (location.protocol === 'chrome-extension:')
        chrome.tabs.query = async () => [await chrome.tabs.get(id)];
    },
    { id: tabs[0] },
  );
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  const toggle = panel.getByRole('switch', { name: 'CORS handling for this tab' });
  await toggle.waitFor();
  await check('fresh tab starts disabled', async () => {
    await assertEventually(() => toggle.getAttribute('aria-checked'), 'false');
  });
  const fetchFrom = (page, path = '/api', options = {}) =>
    page.evaluate(
      async ({ url, options }) => {
        try {
          const response = await fetch(url, options);
          return {
            ok: response.ok,
            status: response.status,
            data: await response.json(),
            requestId: response.headers.get('x-request-id'),
            location: response.headers.get('location'),
            serverHeader: response.headers.get('x-server-header'),
          };
        } catch (e) {
          return { error: e.message };
        }
      },
      { url: `${apiUrl}${path}?nonce=${Math.random()}`, options },
    );
  await check('real cross-origin request is blocked while disabled', async () =>
    assert.ok((await fetchFrom(app)).error),
  );
  await panel.screenshot({ path: join(artifacts, 'sidepanel-standby.png') });
  await toggle.click();
  await assertEventually(() => toggle.getAttribute('aria-checked'), 'true');
  await check(
    'enabled tab reads real API responses with corrected origin and exposed headers',
    async () => {
      const response = await fetchFrom(app);
      assert.equal(response.data?.ok, true, JSON.stringify(response));
      assert.equal(response.requestId, 'origin-test');
      assert.equal(response.location, '/next');
      assert.equal(response.serverHeader, 'preserved');
    },
  );
  await check('another tab at the same URL remains blocked', async () =>
    assert.ok((await fetchFrom(other)).error),
  );
  await check('JSON POST with Authorization passes a real CORS preflight', async () => {
    const response = await fetchFrom(app, '/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer example' },
      body: '{"hello":"world"}',
    });
    assert.equal(response.data?.authorization, 'Bearer example');
  });
  await check('credentialed cross-origin fetch preserves cookies and supports PATCH', async () => {
    await app.evaluate(() => {
      document.cookie = 'origin_test=works; path=/; SameSite=Lax';
    });
    const response = await fetchFrom(app, '/api', {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.ok(response.data?.cookie.includes('origin_test=works'));
  });
  await check(
    'credentialed requests with W3C tracing headers pass preflight without custom settings',
    async () => {
      const tracingHeaders = {
        authorization: 'Bearer example',
        traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
        tracestate: 'origin=test',
        baggage: 'environment=development',
      };
      const response = await fetchFrom(app, '/api', {
        credentials: 'include',
        headers: tracingHeaders,
      });
      assert.equal(
        response.data?.traceparent,
        tracingHeaders.traceparent,
        JSON.stringify(response),
      );
      assert.equal(response.data?.tracestate, tracingHeaders.tracestate);
      assert.equal(response.data?.baggage, tracingHeaders.baggage);
      assert.equal(response.data?.authorization, tracingHeaders.authorization);
    },
  );
  await check('rejected OPTIONS status remains rejected (documented MV3 limit)', async () => {
    assert.ok(
      (
        await fetchFrom(app, '/rejected', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).error,
    );
  });
  await check('same-origin navigation and panel reopening preserve the setting', async () => {
    await app.goto(`${appUrl}/another-page`);
    await panel.reload();
    await assertEventually(() => toggle.getAttribute('aria-checked'), 'true');
    assert.equal((await fetchFrom(app)).data?.ok, true);
  });
  await check('custom allowed headers update live session rules', async () => {
    await panel.getByRole('button', { name: 'Preferences', exact: true }).last().click();
    await panel.getByLabel('Additional allowed headers').fill('x-tenant-id');
    await panel.getByRole('button', { name: 'Save preferences' }).click();
    await panel.getByRole('button', { name: 'Changes saved' }).waitFor();
    await panel.getByRole('button', { name: 'Close dialog' }).click();
    const response = await fetchFrom(app, '/api', {
      credentials: 'include',
      headers: { 'x-tenant-id': 'acme' },
    });
    assert.equal(response.data?.tenant, 'acme');
  });
  await check(
    'native rules keep working while the extension service worker is stopped',
    async () => {
      const cdp = await context.newCDPSession(panel);
      let runningStatus;
      cdp.on('ServiceWorker.workerVersionUpdated', ({ versions }) => {
        const own = versions.find((version) => version.scriptURL.includes(extensionId));
        if (own) runningStatus = own.runningStatus;
      });
      await cdp.send('ServiceWorker.enable');
      await cdp.send('ServiceWorker.stopAllWorkers');
      // Playwright retains a registration handle for stopped extension workers.
      // Observe Chrome's actual running status rather than counting those handles.
      await assertEventually(() => Promise.resolve(runningStatus), 'stopped');
      assert.equal((await fetchFrom(app)).data?.ok, true);
      assert.equal(runningStatus, 'stopped');
      await panel.reload();
      await assertEventually(() => toggle.getAttribute('aria-checked'), 'true');
      await assertEventually(() => Promise.resolve(runningStatus), 'running');
      worker = context
        .serviceWorkers()
        .filter((item) => item.url().includes(extensionId))
        .at(-1);
      assert.equal(
        (await worker.evaluate(() => chrome.declarativeNetRequest.getSessionRules())).length,
        1,
      );
      await cdp.detach();
    },
  );
  await panel.screenshot({
    path: join(artifacts, 'sidepanel-enabled.png'),
    animations: 'disabled',
  });
  await check('side panel fits a 400px viewport without horizontal overflow', async () => {
    const size = await panel.evaluate(() => ({
      height: document.documentElement.scrollHeight,
      width: document.documentElement.scrollWidth,
    }));
    assert.ok(size.width <= 400, JSON.stringify(size));
    assert.ok(size.height >= 600, JSON.stringify(size));
  });
  await check(
    'switch supports keyboard and disabling removes the real network override',
    async () => {
      await toggle.focus();
      await panel.keyboard.press('Space');
      await assertEventually(() => toggle.getAttribute('aria-checked'), 'false');
      assert.ok((await fetchFrom(app)).error);
    },
  );
  await toggle.click();
  await assertEventually(() => toggle.getAttribute('aria-checked'), 'true');
  await check('cross-origin navigation automatically removes the rule', async () => {
    await app.goto(apiUrl);
    await assertEventually(
      () =>
        worker.evaluate(() => chrome.declarativeNetRequest.getSessionRules()).then((r) => r.length),
      0,
    );
  });
  await panel.reload();
  await check(
    'unsupported Chrome pages have a disabled switch and useful explanation',
    async () => {
      await app.goto('chrome://version');
      await panel.reload();
      await panel.getByRole('heading', { name: 'A web tab, please.' }).waitFor();
      assert.equal(await toggle.isDisabled(), true);
    },
  );

  await app.goto(appUrl);
  await panel.reload();
  await toggle.click();
  await assertEventually(() => toggle.getAttribute('aria-checked'), 'true');
  await check('closing an enabled tab removes only its own rule', async () => {
    const closingId = await worker.evaluate(
      async (url) => (await chrome.tabs.create({ url })).id,
      appUrl,
    );
    const result = await panel.evaluate(
      (tabId) => chrome.runtime.sendMessage({ type: 'SET_ENABLED', tabId, enabled: true }),
      closingId,
    );
    assert.equal(result.ok, true);
    assert.equal(
      (await worker.evaluate(() => chrome.declarativeNetRequest.getSessionRules())).length,
      2,
    );
    await worker.evaluate((tabId) => chrome.tabs.remove(tabId), closingId);
    await assertEventually(
      () =>
        worker.evaluate(() => chrome.declarativeNetRequest.getSessionRules()).then((r) => r.length),
      1,
    );
  });
  // There is an active rule at shutdown, so the reset assertion is not vacuous.
  assert.equal(
    (await worker.evaluate(() => chrome.declarativeNetRequest.getSessionRules())).length,
    1,
  );
  await context.close();
  context = await chromium.launchPersistentContext(join(temporary, 'profile'), {
    headless: true,
    channel: 'chromium',
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  const freshWorker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  await check('a browser restart starts with no active CORS rules', async () => {
    assert.deepEqual(
      await freshWorker.evaluate(() => chrome.declarativeNetRequest.getSessionRules()),
      [],
    );
  });

  await check('header preferences survive a full browser restart', async () => {
    assert.equal(
      (await freshWorker.evaluate(() => chrome.storage.local.get('customHeaders'))).customHeaders,
      'x-tenant-id',
    );
  });

  previewBrowser = await chromium.launch({ headless: true });
  const preview = await previewBrowser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  preview.on('pageerror', (error) => failures.push(error.message));
  await preview.goto('http://localhost:5173');
  await preview.getByRole('switch').waitFor();
  await preview.evaluate(() => document.fonts.ready);
  await check('browser preview clearly identifies simulation and supports toggling', async () => {
    assert.ok(await preview.getByText('You’re in the browser preview.').isVisible());
    await preview.getByRole('switch').click();
    await assertEventually(() => preview.getByRole('switch').getAttribute('aria-checked'), 'true');
  });
  await preview.screenshot({
    path: join(artifacts, 'desktop-enabled.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await check(
    'setup guide and preferences open and close with native dialog keyboard support',
    async () => {
      await preview.getByRole('button', { name: /Setup guide/ }).click();
      await preview.getByRole('heading', { name: 'Meet your new shortcut.' }).waitFor();
      await preview.keyboard.press('Escape');
      assert.equal(await preview.getByRole('dialog').count(), 0);
      await preview.getByRole('button', { name: 'Preferences', exact: true }).first().click();
      await preview.getByLabel('Additional allowed headers').fill('bad:header');
      await preview.getByRole('button', { name: 'Save preferences' }).click();
      assert.ok(await preview.getByRole('alert').isVisible());
      await preview.keyboard.press('Escape');
    },
  );
  await check('mobile preview fits a 390px viewport', async () => {
    await preview.setViewportSize({ width: 390, height: 844 });
    await preview.screenshot({
      path: join(artifacts, 'mobile-preview.png'),
      fullPage: true,
      animations: 'disabled',
    });
    assert.ok(await preview.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  });
  await preview.goto('http://localhost:5173/sidepanel.html');
  await preview.getByRole('switch').waitFor();
  await check('side panel preview closes and reopens with its CORS state preserved', async () => {
    const before = await preview.getByRole('switch').getAttribute('aria-checked');
    await preview.getByRole('button', { name: 'Close side panel', exact: true }).click();
    await preview.getByRole('button', { name: 'Open Origin', exact: true }).waitFor();
    await preview.getByRole('button', { name: 'Open Origin', exact: true }).click();
    await assertEventually(() => preview.getByRole('switch').getAttribute('aria-checked'), before);
  });
  await check(
    'side panel fits 320px, 400px and 480px widths without horizontal scrolling',
    async () => {
      for (const width of [320, 400, 480]) {
        await preview.setViewportSize({ width, height: 900 });
        assert.ok(
          await preview.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          `Overflow at ${width}px`,
        );
        await preview.screenshot({
          path: join(artifacts, `side-panel-${width}.png`),
          fullPage: true,
          animations: 'disabled',
        });
      }
    },
  );
  await check(
    'reduced-motion users get instant content transitions and accessible close behavior',
    async () => {
      await preview.emulateMedia({ reducedMotion: 'reduce' });
      assert.equal(
        await preview
          .locator('.app-shell')
          .evaluate((element) => getComputedStyle(element).animationName),
        'none',
      );
      await preview.keyboard.press('Escape');
      await preview.getByRole('button', { name: 'Open Origin', exact: true }).waitFor();
      await preview.getByRole('button', { name: 'Open Origin', exact: true }).click();
      assert.ok(await preview.getByRole('switch').isVisible());
    },
  );
  assert.deepEqual(failures, [], 'Unexpected runtime errors');
  console.log(`\n${results.length} browser checks passed. Screenshots: .artifacts/`);
  await writeFile(
    join(artifacts, 'browser-results.json'),
    JSON.stringify(
      {
        results,
        browserVersion: context.browser()?.version(),
        permissionNote:
          'Test-only manifest pregrants optional host permissions. Native permission prompt is not automated.',
      },
      null,
      2,
    ),
  );
} finally {
  await previewBrowser?.close();
  await context?.close();
  appServer.close();
  apiServer.close();
  await rm(temporary, { recursive: true, force: true });
}

async function assertEventually(read, expected) {
  const until = Date.now() + 10000;
  let value;
  while (Date.now() < until) {
    value = await read();
    if (value === expected) return;
    await new Promise((r) => setTimeout(r, 80));
  }
  assert.equal(value, expected);
}
