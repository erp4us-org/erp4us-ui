# Supplier confirmation review on narrow screens

Refs [#50](https://github.com/erp4us-org/erp4us-ui/issues/50).

| Viewport and theme | Before | After |
| --- | --- | --- |
| 390 × 844, light | [Screenshot](mobile-light-before.png) · [Capture metadata](mobile-light-before.json) | [Screenshot](mobile-light-after.png) · [Capture metadata](mobile-light-after.json) |
| 390 × 844, dark | [Screenshot](mobile-dark-before.png) · [Capture metadata](mobile-dark-before.json) | [Screenshot](mobile-dark-after.png) · [Capture metadata](mobile-dark-after.json) |

The [#31 visual audit](../../ui-audit-31.md) found that the review followed the
input form. [#40](../40/README.md) already moved the review ahead of the form.
On the current baseline after #49, the buyer still has to expand the evidence
to compare the quantity from the excerpt with the ordered quantity or see the
exact order and line IDs. When evidence blocks confirmation, the baseline
opens the entire details section.

The updated preview shows the date and quantity comparisons and the exact
issued order and line before the source disclosure. Review blockers are
visible without opening the excerpt. The disclosure keeps the original
excerpt, source line numbers and technical metadata, including the unknown
requested date. From the review heading, Tab reaches the disclosure, then
**Confirm and apply date** when permitted, then the editable form.

These are full-page English Chromium captures of `/supplier-confirmations`
with comfortable density and focus on the closed source disclosure. The
running Angular app uses synthetic session and Procurement responses
intercepted by Playwright. The focused fixture tests also exercise keyboard
order, zero apply requests during preview or after a denied read, and the
German read-only review with axe and no horizontal overflow at 320 px in dark
mode. The pinned live owner checks remain separate.

To reproduce, use the source SHA in the relevant capture metadata, the
Node version from `.nvmrc`, and the repository's Playwright Chromium setup:

```sh
npx playwright test --config playwright.ui-audit.config.ts \
  --grep 'keyboard preview is read-only' --project mobile-light --project mobile-dark
```

Find the screenshots and metadata under `dist/ui-audit/`.
