# Workspace Article search evidence

Refs [#48](https://github.com/erp4us-org/erp4us-ui/issues/48).

The [#31 visual audit](../../ui-audit-31.md) and its
[original screenshot artifact](https://github.com/erp4us-org/erp4us-ui/actions/runs/47557668315/artifacts/15948432876)
show the Article match below a second search form and the interpreted filter
in `search-from-global-prompt.png`. At 390 × 844, the match is below the
first screen in the full-page capture. The refreshed baseline uses main
after [#47](https://github.com/erp4us-org/erp4us-ui/pull/47), whose shortage
page likewise gives the answer priority over the input and detailed evidence.

| Viewport and theme | Before | After |
| --- | --- | --- |
| 1440 × 900, light | [Desktop light](desktop-light-before.png) | [Desktop light](desktop-light-after.png) |
| 1440 × 900, dark | [Desktop dark](desktop-dark-before.png) | [Desktop dark](desktop-dark-after.png) |
| 390 × 844, light | [Mobile light](mobile-light-before.png) | [Mobile light](mobile-light-after.png) |
| 390 × 844, dark | [Mobile dark](mobile-dark-before.png) | [Mobile dark](mobile-dark-after.png) |

These are full-page `/search` captures from the running Angular application in
Chromium 159.0.8154.6. The same synthetic NovaMotion fixture submits
`Find article NM-1000` from the global workspace input with the keyboard.
The browser uses English and comfortable density. The captures show browser
behavior with synthetic responses, without a live owner or AI provider.

- **Before:** `ef6aba4e577df6a0d69ea51c1054cdd34664b82f` uses the UI from
  `3c9fc45254354a894f1b5ae23839fa70f1423a03`. The repeated search form
  and filter precede the match.
- **After:** `d4839c2f3ccf3dd2bf5500f349ab1d4febef32f4`. The result heading,
  status and Article link lead. The interpreted filter, value and organization
  remain visible above the form. In both 390 px captures, the link moves from
  below the first 844 pixels of the page into that area. After navigation
  focuses the main region, the first Tab reaches the Article link and the
  next reaches the search field. Direct searches keep focus in the field when
  submitted with Enter.

To reproduce, use the corresponding source revision, pinned Node and
Playwright Chromium. The audit config runs all four viewport/theme combinations
and saves `search-from-global-prompt.png`, `workspace-global-prompt.png` and
their JSON provenance under `dist/ui-audit/`.

```sh
npx playwright test --config playwright.ui-audit.config.ts --grep 'the mobile global input opens' --workers=1
```
