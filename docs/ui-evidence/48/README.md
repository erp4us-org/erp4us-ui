# Workspace Article search evidence

Refs [#48](https://github.com/erp4us-org/erp4us-ui/issues/48).

The [#31 visual audit](../../ui-audit-31.md) and its
[original screenshot artifact](https://github.com/erp4us-org/erp4us-ui/actions/runs/47557668315/artifacts/15948432876)
show the Article match below a second search form and the interpreted filter
in `search-from-global-prompt.png`. At 390 × 844, the match is below the
first screen in the full-page capture. The refreshed baseline uses main
after [#47](https://github.com/erp4us-org/erp4us-ui/pull/47), whose shortage
page likewise gives the answer priority over the input and detailed evidence.

These are full-page `/search` captures from the running Angular application.
The same synthetic NovaMotion fixture submits `Find article NM-1000` from
the global workspace input with the keyboard. The browser uses English and
comfortable density. The captures show browser behavior with synthetic
responses, without a live owner or AI provider.

Baseline source: `3c9fc45254354a894f1b5ae23839fa70f1423a03`.

To reproduce, use the corresponding source revision, pinned Node and
Playwright Chromium. The audit config runs all four viewport/theme combinations
and saves `search-from-global-prompt.png`, `workspace-global-prompt.png` and
their JSON provenance under `dist/ui-audit/`.

```sh
npx playwright test --config playwright.ui-audit.config.ts --grep 'the mobile global input opens' --workers=1
```
