# BOM Explorer browser review

Refs [#259](https://github.com/erp4us-org/erp4us-ui/issues/259).

The running Angular views use the NovaMotion simulation at UI source
`6f27b4b004c5966bbfb3b46e9cf95c54c3d629f5`. The metadata records the scoped
route, locale and viewport for each capture.

| Running view | Viewport, locale and theme | Capture |
| --- | --- | --- |
| Directory after `Find BOMs packaging`, showing all authorized statuses | 1280 × 900, English, light | [Screenshot](bom-directory-desktop-en.png) · [Metadata](bom-directory-desktop-en.json) |
| Gross structure for three packaging stations, with the motor path selected | 1280 × 900, English, light | [Screenshot](bom-hierarchy-desktop-en.png) · [Metadata](bom-hierarchy-desktop-en.json) |
| Transitive usage of the motor | 390 × 844, German, dark | [Screenshot](bom-usage-mobile-de.png) · [Metadata](bom-usage-mobile-de.json) |

The directory adapts the [list pattern](../../design/page-patterns/list.svg):
text search stays in the global goal, with the applied search and the shared
filter bar beside the results. The [explorer pattern](../../design/page-patterns/explorer.svg)
uses native disclosure, with the selected path shown in the shared context
panel. The panel stacks on a narrow screen. Keyboard review opened the
draft disclosure and selected an Article without saving, then opened a
hierarchy branch, selected the motor, closed its panel with Escape and
verified focus return.

These captures show the layout and interaction. The `pinned-bom-revisions`
job exercises versioned mutations, scope denial and exact design quantities
with real Manufacturing, Master Data and MongoDB. Its `bom-explorer-browser-*`
artifact contains separate live captures when that run reaches the browser
check.

The [first live directory, hierarchy and mobile usage captures](https://github.com/erp4us-org/erp4us-ui/actions/runs/49136009371/artifacts/16685462525)
used UI merge checkout `dcab57d3448a27c89d958491dbda716aa393962a` (PR head
`f6f0ca4e712063fbfe7a786949e836432e83b124`) and backend
`8890831f0a4a3b1782ae67bc2c815f46d878780c`. The journey reached the exact totals
and usage views before stopping on the draft disclosure locator. See the PR
checks for the full rerun.
