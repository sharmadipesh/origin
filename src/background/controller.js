import {
  createTabRule,
  getOrigin,
  HOST_ACCESS,
  isSupportedTab,
  normalizeHeaders,
  ruleOrigin,
} from '../shared/rules.js';

export function createController(api) {
  let tail = Promise.resolve();
  const serial = (task) => {
    const next = tail.then(task);
    tail = next.catch(() => {});
    return next;
  };
  const rules = () => api.declarativeNetRequest.getSessionRules();
  const preferences = async () =>
    (await api.storage.local.get('customHeaders')).customHeaders || '';
  const hasAccess = () => api.permissions.contains({ origins: HOST_ACCESS });
  const getTab = async (id) => {
    try {
      return await api.tabs.get(id);
    } catch {
      return null;
    }
  };

  async function badge(tabId, enabled) {
    // A tab may close while its badge is being updated. Rules remain authoritative.
    await Promise.allSettled([
      api.action.setBadgeText({ tabId, text: enabled ? 'ON' : '' }),
      api.action.setBadgeBackgroundColor({ tabId, color: '#b9f584' }),
      api.action.setBadgeTextColor({ tabId, color: '#263c2f' }),
      api.action.setTitle({
        tabId,
        title: enabled ? 'Origin · CORS enabled for this tab' : 'Origin · Enable CORS for this tab',
      }),
    ]);
  }

  async function remove(tabId) {
    const own = (await rules()).filter((r) => r.condition.tabIds?.includes(tabId));
    if (own.length)
      await api.declarativeNetRequest.updateSessionRules({ removeRuleIds: own.map((r) => r.id) });
    await badge(tabId, false);
  }

  async function status(tabId) {
    const [tab, current, customHeaders, permitted] = await Promise.all([
      getTab(tabId),
      rules(),
      preferences(),
      hasAccess(),
    ]);
    const own = current.find((r) => r.condition.tabIds?.includes(tabId));
    const supported = isSupportedTab(tab);
    const enabled = !!own && supported && permitted && ruleOrigin(own) === getOrigin(tab.url);
    if (own && !enabled) await remove(tabId);
    return {
      tab: tab ? { id: tab.id, url: tab.url, title: tab.title } : null,
      origin: getOrigin(tab?.url),
      supported,
      enabled,
      customHeaders,
      hasAccess: permitted,
      activeCount: current.length - (own && !enabled ? 1 : 0),
    };
  }

  return {
    status: (tabId) => serial(() => status(tabId)),
    setEnabled: (tabId, enabled) =>
      serial(async () => {
        if (typeof enabled !== 'boolean') throw new Error('Choose an enabled or disabled state.');
        if (!enabled) {
          await remove(tabId);
          return status(tabId);
        }
        const tab = await getTab(tabId);
        if (!isSupportedTab(tab))
          throw new Error('Open a regular HTTP or HTTPS page to enable Origin.');
        if (!(await hasAccess()))
          throw new Error('Website access is required. Enable again to grant access.');
        const rule = createTabRule(tab, await preferences());
        const existing = (await rules()).filter((r) => r.condition.tabIds?.includes(tabId));
        await api.declarativeNetRequest.updateSessionRules({
          removeRuleIds: existing.map((r) => r.id),
          addRules: [rule],
        });
        const latest = await getTab(tabId);
        if (!isSupportedTab(latest) || getOrigin(latest.url) !== getOrigin(tab.url)) {
          await remove(tabId);
          throw new Error('The tab navigated while enabling. Open Origin again on the new page.');
        }
        await badge(tabId, true);
        return status(tabId);
      }),
    onNavigation: (tabId, url) =>
      serial(async () => {
        const own = (await rules()).find((r) => r.condition.tabIds?.includes(tabId));
        if (own && ruleOrigin(own) !== getOrigin(url)) await remove(tabId);
      }),
    remove: (tabId) => serial(() => remove(tabId)),
    reconcile: () =>
      serial(async () => {
        const permitted = await hasAccess();
        for (const rule of await rules()) {
          const tabId = rule.condition.tabIds?.[0];
          const tab = await getTab(tabId);
          if (!permitted || !isSupportedTab(tab) || getOrigin(tab.url) !== ruleOrigin(rule))
            await remove(tabId);
          else await badge(tabId, true);
        }
      }),
    saveHeaders: (input) =>
      serial(async () => {
        // Empty input resets to defaults; otherwise these are additional explicit names.
        normalizeHeaders(input);
        const customHeaders = input.trim() ? normalizeHeaders(input).join(', ') : '';
        const current = await rules();
        const updated = current.map((rule) =>
          createTabRule({ id: rule.condition.tabIds[0], url: ruleOrigin(rule) }, customHeaders),
        );
        await api.declarativeNetRequest.updateSessionRules({
          removeRuleIds: current.map((r) => r.id),
          addRules: updated,
        });
        try {
          await api.storage.local.set({ customHeaders });
        } catch (error) {
          await api.declarativeNetRequest.updateSessionRules({
            removeRuleIds: updated.map((r) => r.id),
            addRules: current,
          });
          throw error;
        }
        return { customHeaders };
      }),
  };
}
