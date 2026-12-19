export const HOST_ACCESS = ['http://*/*', 'https://*/*'];
export const DEFAULT_HEADERS = [
  'accept',
  'accept-language',
  'content-language',
  'content-type',
  'authorization',
  'cache-control',
  'pragma',
  'x-requested-with',
  'x-api-key',
  'x-auth-token',
  'x-csrf-token',
  'x-xsrf-token',
  'x-request-id',
  'x-client-version',
  // W3C propagation is added automatically by OpenTelemetry-instrumented apps.
  'traceparent',
  'tracestate',
  'baggage',
];
export const METHODS = 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS';

export function getOrigin(url) {
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.origin : null;
  } catch {
    return null;
  }
}

export function isSupportedTab(tab) {
  if (!Number.isInteger(tab?.id) || tab.id < 0 || tab.id >= 2147483646 || !getOrigin(tab.url))
    return false;
  const url = new URL(tab.url);
  return (
    url.hostname !== 'chromewebstore.google.com' &&
    !(url.hostname === 'chrome.google.com' && url.pathname.startsWith('/webstore'))
  );
}

export function normalizeHeaders(input = '') {
  if (typeof input !== 'string' || input.length > 4096)
    throw new Error('Keep the header list under 4,096 characters.');
  if (!input.trim()) return [...DEFAULT_HEADERS];
  const parts = input.split(',').map((h) => h.trim().toLowerCase());
  if (parts.length > 64) throw new Error('Use at most 64 header names.');
  if (parts.includes('*'))
    throw new Error('Use explicit header names; wildcards do not support credentialed requests.');
  if (parts.some((h) => !/^[!#$%&'+\-.^_`|~0-9a-z]+$/.test(h))) {
    throw new Error('Enter valid HTTP header names, separated by commas.');
  }
  return [...new Set(parts)];
}

export function createTabRule(tab, customHeaders = '') {
  if (!isSupportedTab(tab)) throw new Error('Open a regular HTTP or HTTPS page to enable Origin.');
  const headers = [...new Set([...DEFAULT_HEADERS, ...normalizeHeaders(customHeaders)])];
  return {
    id: tab.id + 1,
    priority: 1,
    action: {
      type: 'modifyHeaders',
      responseHeaders: Object.entries({
        'access-control-allow-origin': getOrigin(tab.url),
        'access-control-allow-credentials': 'true',
        'access-control-allow-methods': METHODS,
        'access-control-allow-headers': headers.join(', '),
        'access-control-expose-headers':
          'content-length, content-type, etag, x-request-id, x-ratelimit-limit, x-ratelimit-remaining, x-ratelimit-reset',
        'access-control-max-age': '0',
      }).map(([header, value]) => ({
        header,
        operation: header === 'access-control-expose-headers' ? 'append' : 'set',
        value,
      })),
    },
    condition: {
      regexFilter: '^https?://',
      tabIds: [tab.id],
      resourceTypes: ['xmlhttprequest', 'other'],
    },
  };
}

export function ruleOrigin(rule) {
  return rule.action.responseHeaders?.find((h) => h.header === 'access-control-allow-origin')
    ?.value;
}
