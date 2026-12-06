# Procurement review browser evidence

Refs [#40](https://github.com/erp4us-org/erp4us-ui/issues/40).

| Screen | 1440 × 900 light | 390 × 844 light |
| --- | --- | --- |
| Purchase draft preview | [Before](draft-desktop-before.png) · [After](draft-desktop-after.png) | [Before](draft-mobile-before.png) · [After](draft-mobile-after.png) |
| Issued-line confirmation review | [Before](confirmation-desktop-before.png) · [After](confirmation-desktop-after.png) | [Before](confirmation-mobile-before.png) · [After](confirmation-mobile-after.png) |

These are full-page Chromium 159.0.8154.6 captures of `/purchase-drafts` and
`/supplier-confirmations` in English at comfortable density. The running
Angular app uses synthetic NovaMotion session and Procurement responses
intercepted by Playwright. The captures evidence the UI, not live owner behavior.

- **Before:** `cfe2aeb672045bbaeba171741df018e6b53db4d2` (after the workspace-goal change from #39).
- **After:** `2b482e5960c5ef9dbb8e6a6aee5a89e7debbf9c1`. The purchase preview shows the matched Article and
  quantity next to the explicit non-binding save. The confirmation review shows
  the issued quantity and the proposed and current dates before the explicit
  apply action. The scope stays visible, and exact references and excerpt
  evidence are available in the review.

The [capture run](https://github.com/erp4us-org/erp4us-ui/actions/runs/47588596494)
produced a [32-image artifact](https://github.com/erp4us-org/erp4us-ui/actions/runs/47588596494/artifacts/15961662450)
that also includes the reopened draft and recorded confirmation, dark-mode
pairs, and provenance JSON with the full source SHA, browser version, route,
viewport, locale, theme and setup.

To reproduce from the clean **before** or **after** source, install the pinned
Node version, lockfile dependencies and Playwright Chromium, then run:

```sh
npx playwright test --config playwright.ui-audit.config.ts --grep 'review by keyboard|keyboard preview is read-only' --workers=2
```

Captures and provenance are written under `dist/ui-audit/`.
