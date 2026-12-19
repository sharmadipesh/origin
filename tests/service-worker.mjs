import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const temporary = await mkdtemp(join(tmpdir(), 'origin-worker-repro-'));
const appServer = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.url === '/sw.js') {
    res.setHeader('Content-Type', 'application/javascript');
    res.end(`self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  if (new URL(event.request.url).origin !== self.location.origin) event.respondWith(fetch(event.request));
});`);
    return;
  }
  res.setHeader('Content-Type', 'text/html');
  res.end('<!doctype html><title>Origin service worker reproduction</title><h1>Local test</h1>');
});
const apiServer = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  res.setHeader('Content-Type', 'application/json');
  res.end('{"ok":true}');
});
await Promise.all([
  new Promise((r) => appServer.listen(0, '127.0.0.1', r)),
  new Promise((r) => apiServer.listen(0, '127.0.0.1', r)),
]);
const appUrl = `http://127.0.0.1:${appServer.address().port}`;
const apiUrl = `http://127.0.0.1:${apiServer.address().port}/api`;
let context;
try {
  const extension = join(temporary, 'extension');
  await cp(resolve('dist'), extension, { recursive: true });
  const manifest = JSON.parse(await readFile(join(extension, 'manifest.json'), 'utf8'));
  manifest.host_permissions = manifest.optional_host_permissions;
  manifest.permissions.push('declarativeNetRequestFeedback');
  await writeFile(join(extension, 'manifest.json'), JSON.stringify(manifest));
  const systemChrome = process.env.ORIGIN_TEST_CHROME === 'system';
  context = await chromium.launchPersistentContext(join(temporary, 'profile'), {
    headless: true,
    channel: systemChrome ? 'chrome' : 'chromium',
    ignoreDefaultArgs: systemChrome ? ['--disable-extensions'] : undefined,
    args: systemChrome
      ? ['--enable-unsafe-extension-debugging']
      : [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  if (systemChrome) {
    const browserSession = await context.browser().newBrowserCDPSession();
    await browserSession.send('Extensions.loadUnpacked', { path: extension });
    await browserSession.detach();
  }
  console.log('Browser:', context.browser().version());
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  const extensionId = new URL(worker.url()).host;
  const tabId = await worker.evaluate(
    async (url) => (await chrome.tabs.create({ url })).id,
    appUrl,
  );
  const app =
    context.pages().find((p) => p.url().startsWith(appUrl)) || (await context.waitForEvent('page'));
  await app.waitForLoadState();
  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  const enabled = await panel.evaluate(
    (tabId) => chrome.runtime.sendMessage({ type: 'SET_ENABLED', tabId, enabled: true }),
    tabId,
  );
  assert.equal(enabled.ok, true);
  const fetchResult = (url) =>
    app.evaluate(
      async (url) => {
        try {
          const response = await fetch(url, {
            credentials: 'omit',
            headers: { 'x-requested-with': 'OriginTest' },
          });
          return {
            status: response.status,
            origin: response.headers.get('access-control-allow-origin'),
          };
        } catch (error) {
          return { error: error.message };
        }
      },
      `${url}${url.includes('?') ? '&' : '?'}origin_probe=${Math.random()}`,
    );
  const direct = await fetchResult(apiUrl);
  assert.equal(direct.status, 200);
  console.log('Direct page fetch:', direct);
  // An explicitly supplied remote URL is probed without cookies/auth or reading a body.
  const remoteUrl = process.env.ORIGIN_TEST_REMOTE_URL;
  if (remoteUrl) console.log('Unauthenticated remote API:', await fetchResult(remoteUrl));
  await app.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }),
      );
  });
  console.log('Worker controlled:', await app.evaluate(() => !!navigator.serviceWorker.controller));
  const other = await context.newPage();
  await other.goto(appUrl);
  assert.ok(await other.evaluate(() => !!navigator.serviceWorker.controller));
  const viaWorker = await fetchResult(apiUrl);
  console.log('Worker-forwarded page fetch:', viaWorker);
  assert.ok(viaWorker.error, 'Strict tab rule must not turn into a shared-origin worker rule');
  const cdp = await context.newCDPSession(app);
  await cdp.send('Network.enable');
  await cdp.send('Network.setBypassServiceWorker', { bypass: true });
  await app.reload();
  const bypassed = await fetchResult(apiUrl);
  console.log('Bypassed page fetch:', bypassed);
  assert.equal(bypassed.status, 200);
  const otherResult = await other.evaluate(async (url) => {
    try {
      await fetch(url, { headers: { 'x-requested-with': 'OriginTest' } });
      return 'unexpected success';
    } catch {
      return 'blocked';
    }
  }, apiUrl + '?other-tab=1');
  assert.equal(otherResult, 'blocked');
  console.log('Other tab remains isolated:', otherResult);
  if (remoteUrl) console.log('Bypassed unauthenticated remote API:', await fetchResult(remoteUrl));
  console.log('Service worker limitation and per-tab bypass verified.');
} finally {
  await context?.close();
  appServer.close();
  apiServer.close();
  await rm(temporary, { recursive: true, force: true });
}
