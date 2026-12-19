import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTabRule,
  getOrigin,
  isSupportedTab,
  normalizeHeaders,
  DEFAULT_HEADERS,
} from '../src/shared/rules.js';

test('only real HTTP(S) tabs can be activated', () => {
  assert.equal(isSupportedTab({ id: 1, url: 'http://localhost:5173/path' }), true);
  for (const tab of [
    { id: -1, url: 'https://example.com' },
    { id: 1, url: 'chrome://extensions' },
    { id: 1, url: 'file:///tmp/a' },
    { id: 2 },
    null,
  ]) {
    assert.equal(isSupportedTab(tab), false);
  }
  assert.equal(isSupportedTab({ id: 1, url: 'https://chromewebstore.google.com/detail/a' }), false);
});

test('origin preserves scheme and port but discards path, query and credentials', () => {
  assert.equal(getOrigin('http://localhost:3000/secret?token=a'), 'http://localhost:3000');
  assert.equal(getOrigin('https://u:p@example.com/a'), 'https://example.com');
  assert.equal(getOrigin('chrome://extensions'), null);
  assert.equal(getOrigin('bad input'), null);
});

test('a rule can only change the selected tab and reflects an exact origin', () => {
  const rule = createTabRule({ id: 27, url: 'http://localhost:3000/app' });
  assert.deepEqual(rule.condition.tabIds, [27]);
  assert.deepEqual(rule.condition.resourceTypes, ['xmlhttprequest', 'other']);
  assert.equal(rule.action.type, 'modifyHeaders');
  assert.equal(rule.action.requestHeaders, undefined);
  const headers = Object.fromEntries(rule.action.responseHeaders.map((h) => [h.header, h.value]));
  assert.equal(headers['access-control-allow-origin'], 'http://localhost:3000');
  assert.equal(headers['access-control-allow-credentials'], 'true');
  assert.ok(headers['access-control-allow-headers'].includes('authorization'));
  assert.ok(!headers['access-control-allow-headers'].includes('*'));
  assert.equal(headers['access-control-max-age'], '0');
  assert.ok(
    rule.action.responseHeaders
      .filter((h) => h.header !== 'access-control-expose-headers')
      .every((h) => h.operation === 'set'),
  );
});

test('custom header names are normalized, deduplicated and validated', () => {
  assert.deepEqual(normalizeHeaders('X-Api-Key, x-api-key, X-Tenant-ID'), [
    'x-api-key',
    'x-tenant-id',
  ]);
  assert.deepEqual(normalizeHeaders(''), DEFAULT_HEADERS);
  assert.throws(() => normalizeHeaders('X-Api-Key\r\nInjected: evil'), /valid HTTP header/);
  assert.throws(() => normalizeHeaders('*'), /explicit/);
  assert.throws(() => normalizeHeaders(Array(80).fill('x-header').join(',')), /64/);
  const rule = createTabRule({ id: 2, url: 'https://example.com' }, 'X-Tenant-ID');
  assert.ok(
    rule.action.responseHeaders
      .find((h) => h.header === 'access-control-allow-headers')
      .value.includes('x-tenant-id'),
  );
});

test('invalid tabs never create a global rule', () => {
  assert.throws(() => createTabRule({ id: undefined, url: 'https://example.com' }), /HTTP/);
  assert.throws(() => createTabRule({ id: 1, url: 'chrome://settings' }), /HTTP/);
});

test('exposed response headers append to server policy instead of replacing it', () => {
  const rule = createTabRule({ id: 9, url: 'http://localhost:5173' });
  const exposure = rule.action.responseHeaders.find(
    (h) => h.header === 'access-control-expose-headers',
  );
  assert.equal(exposure.operation, 'append');
});

test('default rules allow W3C tracing headers used by instrumented frontends', () => {
  const rule = createTabRule({ id: 14, url: 'http://localhost:3000' });
  const allowed = rule.action.responseHeaders
    .find((header) => header.header === 'access-control-allow-headers')
    .value.split(', ');
  for (const header of ['traceparent', 'tracestate', 'baggage']) {
    assert.ok(allowed.includes(header), `${header} must work without custom configuration`);
  }
});
