# Material-shortage browser evidence

Refs [#42](https://github.com/erp4us-org/erp4us-ui/issues/42).

| Viewport and theme | Before | After |
| --- | --- | --- |
| 1440 × 900, light | [Desktop](desktop-before.png) | [Desktop](desktop-after.png) |
| 390 × 844, dark | [Mobile](mobile-before.png) | [Mobile](mobile-after.png) |

These are full-page captures of `/material-shortages` from the running Angular
app in Chromium 159.0.8154.6, English, comfortable density. The same synthetic
NovaMotion browser fixture submits an exact plan through the workspace goal and
checks purchase evidence with the keyboard. No live owner is involved.

- **Before:** `c82f83f71c19ca959a9485c25435ca1b237cee49`. Exact identifiers
  precede the historical result, whose affected paths start collapsed. The
  Inventory allocation is below the Procurement and frozen-plan references.
- **After:** `4ded48433854c72eb2ebd9999925855a89a99b5c`. The leading view shows
  20 required / 8 held / 12 missing at netting, the first affected path, and
  20 required / 14 held / 6 missing in the current snapshot. The four issued
  pieces and recorded supplier date appear separately from received supply,
  for which the view has no evidence. Additional paths, source references,
  and timestamps can be opened on demand.

The [capture run](https://github.com/erp4us-org/erp4us-ui/actions/runs/47594710726)
produced [before](https://github.com/erp4us-org/erp4us-ui/actions/runs/47594710726/artifacts/15964650964)
and [after](https://github.com/erp4us-org/erp4us-ui/actions/runs/47594710726/artifacts/15964017646)
artifacts with all four desktop/mobile, light/dark combinations and JSON
provenance. All eight captures fit their viewport width.

To reproduce the after captures with the pinned Node version, lockfile
dependencies and Chromium installed:

```sh
npx playwright test --config playwright.ui-audit.config.ts --grep 'capture material shortage comparison with issued supply' --workers=2
```

For the before captures, run the same command with the two capture harness files
(`playwright.ui-audit.config.ts` and `tests/material-shortages.spec.ts`) from the
after revision over the before checkout. The UI audit records the application
source SHA; it writes the PNGs and JSON under `dist/ui-audit/`.
