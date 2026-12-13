# BOM Explorer browser review

Refs [#259](https://github.com/erp4us-org/erp4us-ui/issues/259).

The running Angular views use the NovaMotion simulation at UI source
`d8d3ebd632cd6ac25e16ae117bb1db7c42dcd8c0`. The metadata records the scoped
route, locale and viewport for each capture.

| Running view | Viewport, locale and theme | Capture |
| --- | --- | --- |
| Directory after `Find BOMs packaging` | 1280 × 900, English, light | [Screenshot](bom-directory-desktop-en.png) · [Metadata](bom-directory-desktop-en.json) |
| Gross structure for three packaging stations, with the motor path selected | 1280 × 900, English, light | [Screenshot](bom-hierarchy-desktop-en.png) · [Metadata](bom-hierarchy-desktop-en.json) |
| Transitive usage of the motor | 390 × 844, German, dark | [Screenshot](bom-usage-mobile-de.png) · [Metadata](bom-usage-mobile-de.json) |

The [list pattern](../../design/page-patterns/list.svg) uses the single global
goal for text search; the directory puts the applied search and owner filters
beside the results. The [explorer pattern](../../design/page-patterns/explorer.svg)
uses native disclosure, with the selected path shown in the shared context
panel. The panel stacks on a narrow screen. Keyboard review opened a branch,
selected the motor, closed its panel with Escape and verified focus return.

These captures show the layout and interaction. The `pinned-bom-revisions`
job exercises versioned mutations, scope denial and exact design quantities
with real Manufacturing, Master Data and MongoDB. Its `bom-explorer-browser-*`
artifact contains separate live captures when that run reaches the browser
check.
