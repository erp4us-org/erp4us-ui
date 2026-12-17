# Scoped notification inbox

Refs [#262](https://github.com/erp4us-org/erp4us-ui/issues/262) and [#258](https://github.com/erp4us-org/erp4us-ui/issues/258).

| Running Angular view | Route | Viewport, locale and theme | Capture |
| --- | --- | --- | --- |
| Inbox opened by keyboard | `/` | 1440 × 900, English, light | [Screenshot](design-reference-shortage-inbox-desktop.png) · [Metadata](design-reference-shortage-inbox-desktop.json) |
| Exact frozen shortage evidence opened from the inbox | `/material-shortages/:order/:line/:plan` with verified scope | 1440 × 900, English, light | [Screenshot](design-reference-shortage-frozen-evidence.png) · [Metadata](design-reference-shortage-frozen-evidence.json) |
| Compact footer with a truncated unread count | `/` | 360 × 780, German, dark | [Screenshot](design-reference-shortage-footer-mobile-de.png) · [Metadata](design-reference-shortage-footer-mobile-de.json) |
| Inbox after paging and returning by keyboard | `/` | 360 × 780, German, dark | [Screenshot](design-reference-shortage-inbox-mobile-de.png) · [Metadata](design-reference-shortage-inbox-mobile-de.json) |

Captures use the revision in the metadata and the repository's Chromium browser fixtures with a synthetic session, Registry inbox and Inventory response. They show presentation and interaction; the separate [Backend #560 owner proof](https://github.com/erp4us-org/erp4us/actions/runs/49040605241/job/150845834287) checks real owner authorization, delivery and actor state. The [Workspace shell guide](../../../DEVELOPMENT.md#scoped-notification-inbox--isolated-opt-in) documents the remaining opt-in and Platform integration boundary.

Run `npm run test:e2e -- tests/workspace-notifications.spec.ts` to capture these views under `test-results/`.
