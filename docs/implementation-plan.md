# Origin CORS extension

Build a React popup and Manifest V3 module service worker. A native declarativeNetRequest session rule is the source of truth for each enabled tab; session storage holds UI preferences only. The rule sets the tab's exact origin (including port), allows credentials, common methods and an explicit list of headers. No Origin spoofing, content script, traffic collection, proxy, or blocking webRequest API.

The user has specified a complete build, installation documentation, secure permissions, polished visuals, and verification. Proceed with those requirements as the design brief.

- [x] Test tab validation, origin handling, rule generation and lifecycle behavior before implementing the rule/controller modules.
- [x] Build session-rule controller with serial mutations, navigation/close cleanup, restart reconciliation, badge state, and structured error messages. Request optional HTTP(S) host access at activation.
- [x] Build premium responsive React interface with a 400px popup, one-switch activation, reload, supported-tab feedback, advanced header settings and help. Outside Chrome, show an explicitly labeled interactive preview with installation guide.
- [x] Package local fonts/icons, explicit CSP, stable background entry and installable manifest. Build output must contain all required files.
- [x] Verify in Chromium with an isolated profile: CORS blocked before enable, actual and preflight requests succeed after enable, second tab stays blocked, credentials, disable, origin navigation and worker persistence. Verify UI keyboard, narrow layout and error states.
- [x] Deliver build, zip, source and installation/troubleshooting instructions describing real MV3 limits.

## Visual direction

Origin: light stone canvas, deep forest ink, vivid mint activation, editorial Manrope headings, DM Sans text, hairline borders, precise rounded surfaces. The browser preview is a full development workspace; installed popup is a focused compact control. Motion respects reduced-motion preference. No fabricated traffic metrics.

## Scope and limitations

Only HTTP(S) tabs. Rules modify response headers for fetch/XHR and OPTIONS traffic in the selected tab; the exact top-level origin is allowed. Do not remove security headers, rewrite outbound auth/cookies, or change status codes. Same-origin reloads retain activation; cross-origin navigation disables it. Access permissions are optional but necessarily cover arbitrary API hosts. Preflight must reach a successful server response. Site worker-generated/cache responses, mixed content, TLS, authentication, private network permissions, custom credentialed headers beyond configured list, and unrelated iframe origins are outside the simple toggle's guarantees.
