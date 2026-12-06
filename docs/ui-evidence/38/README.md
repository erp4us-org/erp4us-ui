# Workspace goal browser evidence

Refs [#38](https://github.com/erp4us-org/erp4us-ui/issues/38).

| Viewport | Before | After |
| --- | --- | --- |
| 1440 × 900, light | [Desktop](desktop-before.png) | [Desktop](desktop-after.png) |
| 390 × 844, light | [Mobile](mobile-before.png) | [Mobile](mobile-after.png) |

These are full-page Chromium 159.0.8154.6 screenshots of `/` in English at
comfortable density. They show the synthetic NovaMotion workspace after entering
`Find article NM-1000` and tabbing to **Continue**. The Angular app used
Playwright browser fixtures for session and Article data.

The base is `638f627a5962d5b9f5fb283cac48538750c72e1f`; the after source is
`04f755537422547b92e133ac66c102e769405329`. The [capture artifact](https://github.com/erp4us-org/erp4us-ui/actions/runs/47583053408/artifacts/15959272065)
also includes the dark-mode pairs and provenance for all eight images.

On desktop the goal now has a dedicated row immediately below the organization
selector. At 390 px the field and button stack, and the examples wrap without
horizontal scrolling. Direct links and theme controls follow the goal in visual
and tab order. The normal browser suite also verifies keyboard operation and axe
at 320 px.

To reproduce the captures, use the pinned Node version and installed Chromium
from either clean source revision:

```sh
npx playwright test --config playwright.ui-audit.config.ts --grep 'the mobile global input opens'
```
