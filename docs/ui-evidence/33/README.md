# Sales table browser evidence

Refs [#33](https://github.com/erp4us-org/erp4us-ui/issues/33).

| View | Before | After |
| --- | --- | --- |
| 390 × 844, light | [Saved orders](mobile-before.png) | [Saved orders](mobile-after.png) |
| 1440 × 900, light | [Saved orders](desktop-before.png) | [Saved orders](desktop-after.png) |
| 390 × 844, dark | | [Scrolled to the keyboard-focused review action](mobile-review-after.png) |

These are full-page Chromium 159.0.8154.6 captures of `/sales/orders` in
English at comfortable density with synthetic Sales fixtures. The before source
is `90998b3dec3a3a4cd45d825cca85a30d5dec6dcf`; the after source is
`f6652be9d3a76b33e5d1bfee9fbd3c72296a00a8`. They show the Angular UI against
browser fixtures; no backend or identity service was used.

On the narrow layout the customer remains readable at the start of the table.
The scroll hint points to the remaining columns and the table can scroll to
the order total, status and row actions. In this six-order fixture the 390 px
document stays within the viewport and its full-page capture drops from 8,050
to 1,350 px tall. The desktop table fits in place and retains its row height.

To reproduce the captures, use the pinned Node version and installed Chromium,
and run from either clean source revision:

```sh
npx playwright test --config playwright.ui-audit.config.ts --grep 'Sales list'
```

The audit writes PNGs and metadata to `dist/ui-audit/`. The normal Playwright
suite runs `tests/sales-table.spec.ts`, including the 720 CSS px zoom-equivalent
viewport and the German, dark-theme keyboard path.
