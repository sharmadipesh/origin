# Origin

**CORS drama? Flip the switch.**

One tab. One toggle. Back to building.

Origin is a React-powered Chrome extension that handles common CORS response-header issues in the development tab you choose. A native side panel, smooth transitions, and a little less friction between localhost and your API.

**[⬇ Download ZIP — includes the ready-to-use dist folder](https://github.com/sharmadipesh/origin/archive/refs/heads/main.zip)** · [View dist folder](dist/)

Extract the ZIP, then load `origin-main/dist` in Chrome. No Node.js, npm, or build step needed.

<p align="center">
  <img src="docs/images/origin-side-panel.png" alt="Origin's native Chrome side panel with CORS enabled for a local development tab" width="360">
</p>

<p align="center"><em>The actual Chrome side panel, captured against a local test page.</em></p>

## Small switch. Big dev energy.

- **Your tab, your rules.** Enable one tab; other tabs keep their own settings.
- **Close it. Keep cooking.** Closing the panel keeps that tab's CORS setting active.
- **Built to stay in your flow.** Native side panel, toolbar toggle, Escape to close, and reduced-motion support.
- **Reload without the ritual.** Activation survives same-origin reloads and background-worker sleep for the current browser session.
- **Headers, handled.** Explicit origins, credentialed requests, common auth and tracing headers, and custom header names.
- **Local by design.** No account, proxy service, analytics, or remote runtime code.

**Chrome 141+ · Manifest V3 · React · v1.1.0**

[Install](#install-the-included-build) · [Use it](#use-it) · [Develop](#build-and-develop) · [Limits](#what-it-can-and-cannot-fix)

## Install the included build

1. **[Download Origin ZIP](https://github.com/sharmadipesh/origin/archive/refs/heads/main.zip)** and extract it.
2. Open `chrome://extensions` in Google Chrome **141 or later**.
3. Enable **Developer mode** in the upper-right corner.
4. Click **Load unpacked** and select **`origin-main/dist`** inside the extracted folder. Choose the `dist` folder containing `manifest.json`, rather than the repository's top-level folder.
5. Pin **Origin** from Chrome's Extensions puzzle menu, open your development tab, and click Origin to get started.

The [dist folder](dist/) contains the ready-to-install extension. Keep the extracted folder in place after loading it in Chrome.

Prefer a standalone extension ZIP? Run `npm run package` to create `release/origin-chrome.zip`. Unzip it before selecting **Load unpacked**. Chrome cannot load a ZIP directly. Keep the loaded folder in place.

## Use it

1. Open the tab running your frontend, for example `http://localhost:3000`.
2. Click Origin to open its side panel. If prompted by the panel, click **Allow website access** once, then turn on the CORS switch. The first website-access request opens Chrome's permission prompt; approve it to let Origin modify API response headers.
3. Reload the tab or retry the failing request. A green **ON** toolbar badge identifies enabled tabs.
4. Switch tabs to control the newly selected tab. The panel updates automatically; enabled tabs keep their own state.
5. Click the toolbar icon again, the panel’s close button, or Chrome’s close control to hide the panel. **Closing the panel does not turn CORS off.** Pressing Escape inside Origin also closes it when no dialog is open.
6. Turn the CORS switch off to stop handling requests in that tab.

Activation follows the **tab ID and the exact top-level origin**, including scheme and port. It survives same-origin reloads and the extension service worker sleeping. It ends when you disable it, close the tab, navigate to a different origin (including a different localhost port), restart the browser, or reload/update the extension. Duplicated and newly opened tabs start disabled. Custom header preferences survive browser restarts.

Preferences let you add comma-separated request-header names, such as `x-tenant-id`. Common headers, including `Authorization`, `Content-Type`, `X-Api-Key`, CSRF headers, `X-Requested-With`, and W3C tracing headers (`traceparent`, `tracestate`, `baggage`), are included automatically. Custom names apply to all currently enabled tabs and future activations.

## Updating an existing installation to the side panel

The new build is **v1.1.0**. Keep the extension installed. If Chrome loaded this project's `dist/` folder, click **Reload** on Origin's card in `chrome://extensions`, then click its toolbar icon. If you installed an extracted ZIP elsewhere, replace that folder's contents with the new ZIP before clicking Reload. New manifest permission: **`sidePanel`**, used only for native browser UI. There are no new API-host permissions.

Chrome handles the outer panel opening/closing animation. Origin adds a short content entrance/exit transition and respects reduced-motion settings. The toolbar toggle and Chrome's own close control use native behavior. The panel can be resized with Chrome's divider, and remains open when you click back into your page. It follows the active tab within its own browser window and does not follow focus into another window.

Reloading/updating the extension clears session activation rules; enable your development tab once afterward. Existing custom-header preferences, including the tracing headers, remain saved.

## Build and develop

Requires Node.js **22.12+** and npm.

```sh
git clone https://github.com/sharmadipesh/origin.git
cd origin
npm ci
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). This is an **explicitly labeled interactive browser preview**. Its toggle simulates state in `sessionStorage`; it does not modify browser requests. The preview uses the same React components as the extension. `http://localhost:5173/sidepanel.html` previews the full-height panel, including its close/reopen transition.

```sh
npm run build       # Creates the installable dist/ directory
npm run package     # Builds and creates release/origin-chrome.zip
npm test            # Rule validation and background lifecycle tests
npm run check       # Unit tests and production build validation
npm run format      # Format source with Prettier
```

After changing extension source, build again, click **Reload** on Origin's card in `chrome://extensions`, and reopen the side panel. Reloading an extension clears session activation rules by design.

## How it works

A module service worker installs native [`declarativeNetRequest` session rules](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest). Each rule has a **single `condition.tabIds` entry**. No global rule is created. Chrome applies those rules even while the extension's worker is asleep; the rules themselves are the source of truth for activation.

For network `fetch`/XHR responses and associated OPTIONS traffic (`xmlhttprequest` and `other` resource types), Origin:

| Response header                    | Behavior                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------ |
| `Access-Control-Allow-Origin`      | Replaces with the selected tab's exact origin, never `*`                 |
| `Access-Control-Allow-Credentials` | Sets `true`                                                              |
| `Access-Control-Allow-Methods`     | Allows GET, HEAD, POST, PUT, PATCH, DELETE and OPTIONS                   |
| `Access-Control-Allow-Headers`     | Sets explicit common header names plus your custom names                 |
| `Access-Control-Expose-Headers`    | Appends common response metadata; preserves the server's exposed headers |
| `Access-Control-Max-Age`           | Sets `0` to avoid granting new long-lived preflight cache entries        |

The extension does **not** rewrite outbound `Origin`, cookies, authorization, or other request headers. Authentication and server authorization work as usual. Navigation requests, images, scripts, WebSockets and unrelated browser requests are not targeted.

## Permissions and privacy

- **`activeTab`** identifies the tab you invoke Origin on, without requesting browsing-history access.
- **`declarativeNetRequestWithHostAccess`** installs supported response-header rules. No deprecated blocking `webRequest` API is used.
- **`storage`** stores only your custom-header preferences locally.
- **`sidePanel`** hosts the interface in Chrome’s native side panel and supports toolbar opening/closing. It does not grant access to website content.
- **Optional HTTP(S) host access** is requested from a switch click, not at installation. Arbitrary production API destinations need host access beyond the localhost page; `activeTab` alone cannot grant that. Permission applies broadly, while the actual rules remain strictly tab-specific. Withholding website access prevents operation; grant it again when enabling.

No content scripts, remote code, proxy service, analytics, request logs, browsing-history storage, or external runtime dependencies. Fonts and icons ship locally. Extension pages use a self-only Content Security Policy. Only messages from the extension's own pages are accepted. Turning the switch off removes the rule; it does not revoke the optional host grant. Revoke that in Chrome's extension settings when desired.

Use Origin only in development tabs you trust. Enabling CORS intentionally relaxes cross-origin response access in the selected tab. Cross-origin iframes have different origins and are not covered by the top-level origin policy. Requests without a tab association, including some page service-worker traffic, are not covered.

## What it can and cannot fix

Origin fixes common **missing, duplicate, or incorrect CORS response headers** when a response reaches Chrome's network stack. It supports credentialed requests by using an explicit origin and explicit allowed-header names; wildcard rules would not suffice. See [MDN's allowed-header semantics](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Allow-Headers).

It cannot change a server's status code or fabricate an OPTIONS response. If preflight returns **401, 403, 404, 405**, a redirect, a connection error, or no response, you may still need a local development proxy or server support. It cannot bypass login, server-side origin checks, expired tokens, TLS errors, mixed content, CSP, third-party cookie restrictions, Chrome's local-network permissions, or other security policies. It cannot make an API implement a method it does not support.

Responses synthesized by a site's service worker or returned from its CacheStorage may not reach DNR. For these, bypass the site's service worker in DevTools and retry. See [Chrome's service-worker limitations](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest#interactions-with-service-workers).

The extension does not clear existing browser caches or undo a request already in flight. Reload and retry after changing state; if a cached preflight is confusing your results, clear that site's data or test in a fresh tab. Internal Chrome pages, `file://`, other extension pages and the Chrome Web Store cannot be activated.

## Tracing headers and version 1.0.1

Version **1.0.1** includes `traceparent`, `tracestate`, and `baggage` by default. Instrumented frontends such as OpenTelemetry apps add these headers automatically. A preflight that names `traceparent` as disallowed needs these headers in `Access-Control-Allow-Headers`, including when credentials are used.

For an already-installed v1.0.0 build, you can immediately add `traceparent, tracestate, baggage` under **Origin → Preferences → Additional allowed headers** and save, then reload the app. No reinstall is necessary. Loading the v1.0.1 build also includes the fix by default.

## Workbox or an old localhost service worker

If the console mentions Workbox `NetworkOnly`, `no-response`, or `sw.js`, the site's service worker may be forwarding the request without a tab association. Strict `tabIds` rules cannot match that network request. Expanding the rule to the entire initiator origin would also affect other tabs, so Origin does not do that.

1. In the affected tab, open **DevTools → Application → Service workers** and check **Bypass for network**, then reload with DevTools open.
2. If the worker is obsolete (the current app no longer registers it, or `/sw.js` returns 404), click **Unregister** beside that localhost origin. Close tabs for that origin and reopen the app so the previous controller is released. This does not clear cookies or site storage.
3. A newly opened tab starts disabled: enable Origin again in that tab and retry.
4. If a fresh request still fails, check the OPTIONS entry in **Network**. Record only its status code, `Access-Control-Allow-Origin` response header, and `Access-Control-Request-Headers` names. Do not share authorization values or cookies. Origin's **Manage extension → Site access** must include the API's host as well as localhost.

The `npm run test:workers` regression reproduces service-worker forwarding, confirms the tab-specific bypass restores requests, and verifies another tab remains blocked. It uses local test servers by default. On macOS, `ORIGIN_TEST_CHROME=system npm run test:workers` tests the installed Google Chrome in a temporary, isolated profile. `ORIGIN_TEST_REMOTE_URL` optionally probes a specified API without cookies, authorization, or reading its response body.

## Verification

```sh
npx playwright install chromium
npm run dev -- --port 5173
# In another terminal, after npm run build:
npm run test:browser
npm run test:panel   # Real toolbar opening/closing, persistence and selected-tab tracking
```

Browser tests launch a temporary Chromium profile, load the built extension, and start two real local HTTP servers with an intentionally incorrect CORS policy. They verify actual fetch behavior, preflights with Authorization, credentialed requests and cookies, preserving exposed response headers, another tab remaining blocked, native rules working while the service worker is stopped, disabling, tab-close and navigation cleanup, fresh-browser reset, panel resizing, keyboard toggling, dialogs, validation errors and mobile overflow.

For browser automation only, a temporary copy of the manifest **pregrants the optional HTTP(S) host permissions**. Production assets and background code are unchanged. Native Chrome permission prompts are not page-automated; approve the first-use website-access prompt when installing normally. Unit tests also cover revoked access, rule-installation failures, concurrent toggles, custom-header validation and controller recreation.

Native side-panel tests open the actual Chrome panel through its toolbar action in an isolated profile. They check in-panel close, toolbar toggle, tab-state restoration and multiple-window isolation.

Screenshots and a machine-readable result list are written to `.artifacts/`. Tests do not use your personal Chrome profile.

## Project layout

```text
public/manifest.json             MV3 manifest and least-privilege permission declarations
public/icons/                    Local toolbar and installation icons
public/licenses/                 Bundled font licenses
src/shared/rules.js              Tab validation, header validation and native rule construction
src/background/controller.js    Serialized tab state, rule lifecycle and preferences
src/background/index.js         Chrome events and validated message boundary
src/panel/                       React panel, active-tab tracking, Chrome adapter and preview
scripts/                         Build validation, icon generation and packaging
tests/                           Native Chrome integration and unit tests
dist/                            Ready-to-load production extension
release/origin-chrome.zip         Packaged build; unzip to install
```

React and Vite compile to local extension assets. Fonts: DM Sans and Manrope (SIL Open Font License, included). Icons: Lucide (ISC).
