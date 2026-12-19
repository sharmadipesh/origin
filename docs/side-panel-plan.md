# Origin side panel migration

The requested change replaces the action popup with Chrome's native, persistent side panel and preserves the existing response-header rules, permissions for API hosts, custom-header preferences and per-tab activation.

- [x] Declare a native side panel, configure Chrome's toolbar toggle, remove the popup action, and ship a v1.1.0 build. Native close support requires Chrome 141+.
- [x] Track the selected tab in the panel's own window. Discard stale results during quick tab switches; disable controls while switching. Closing the panel must never disable CORS.
- [x] Adapt the existing warm stone / forest / mint UI for a resizable full-height panel, with header controls, entrance and exit transitions, reduced-motion support and a reopenable labeled browser preview.
- [x] Keep request/response rules and stored custom-header settings intact. Validate real CORS requests, credentials and W3C tracing after migration.
- [x] Verify native panel registration, opening/closing, tab switching and multiple-window isolation; inspect narrow and wide layouts. Update installation instructions and ZIP.

Chrome owns the outer panel frame, size, position and native slide transition. Origin animates its own contents; it does not inject an overlay into websites or remove browser security protections. The toolbar uses Chrome's supported openPanelOnActionClick behavior. The in-panel close button calls sidePanel.close after a short content exit transition.

## Verification

25 unit checks, 24 browser/network/layout checks and 11 native side-panel checks pass. Native tests exercise the toolbar action, real Chrome close events, Escape, tab switching, multiple windows and a production-permission first-use profile. Regression tests cover delayed permission settlement during reload, stale tab-query results and focus-induced scrolling of the decorative control card.
