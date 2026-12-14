# Sales order number lookup

These are screenshots of the running Workspace from UI revision
`bd1cb63`, in English/light mode, using the synthetic NovaMotion
`partial-fulfillment` scenario.

| Screenshot | View | Viewport |
| --- | --- | --- |
| [Both order kinds](desktop.png) | `/sales/orders`, browsing ordinary and partial orders together | 1280 × 900 |
| [Exact-number result](mobile.png) | `/sales/orders`, after submitting `SO-00000272` in the shared Workspace search | 390 × 844 |
| [Partial fulfillment](mobile-detail.png) | `/sales/orders/:id`, with the verified company, organization and `kind=partial-delivery` | 390 × 844 |

From **Sales orders**, **Order number** is the default filter and both rows
open by their business number. The same number in the global goal opens the
same list with an applied filter. Open the partial row and start at its
warehouse decision; browser Back returns to the exact-number result. The
list follows the [page pattern](../../design/page-patterns/list.svg): heading,
filters, applied criteria and results. Instead of a generic sort, it uses
Sales' fixed cursor order. The customer picker remains beside the filters.
On the narrow layout the scoped header retains a separate search row, and
the table has a scroll cue for columns outside the viewport.

This rehearsal establishes browser presentation and navigation with
synthetic data. The separate `pinned-article` CI job collects screenshots and
metadata for tests with the real Sales and Inventory owners in its
`article-catalog-browser-*` artifact.
