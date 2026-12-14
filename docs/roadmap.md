# UI working roadmap

A short, living plan for the next UI slices. It follows the integrated
Workspace RFC [erp4us#191](https://github.com/erp4us-org/erp4us/issues/191),
the process and task navigators of
[erp4us#512](https://github.com/erp4us-org/erp4us/issues/512), and the owner
capabilities on Backend main `284061c` that the UI does not use yet. Requirements
stay in erp4us; this file only orders the UI work. Update it when a slice ships.

## How every slice is built

- **Search first.** Each list page lends the central Workspace search its query
  and filters, declares who keeps the search in the link, and is offered only
  with the read grant. Exact references (numbers, SKUs) open the record from
  the global input, and every typed goal has an English and a German form.
- **Owner-backed only.** Wire a capability only when its owner contract exists
  on Backend main; show unknown, denied, stale and unavailable distinctly.
- **Small PRs** with a mock scenario, focused fixture tests, a mock walkthrough
  and running screenshots for visible changes. PRs run the fast gate; full
  suites run nightly (README, "CI scope during development").
- Reuse the [design guide and page patterns](design/README.md); no big-bang
  redesign.

## Slices

The [December page review](ui-review-2026-12.md) lists what each page needs
against the Workspace vision. Slices 3 and 3a build its shared blocks first
(record header, facts grid, related records, process and task navigators).

| #   | Slice                                                                                                                                                                                                                                                                                                                                    | Owner basis                         | State       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ----------- |
| 1   | **Central search foundation.** Per-page link mode and grant-gated page search; fix search on Warehouses, Kanban and Purchase orders; BOM navigation race; `Find purchase orders` / `Bestellungen finden` and bare `PO-…` numbers; consistent German goal prefixes; search state in links where the page accepts it.                      | existing                            | done        |
| 2   | **Sales quotations.** Directory with central search and `SQ-`/number lookup, detail, draft edit, issue, accept, decline, convert to order; documents on the quotation.                                                                                                                                                                   | erp4us#541, Documents 1.2.0         | in progress |
| 3   | **Process and task navigators (#512).** Descriptor-driven compact horizontal process strip with drill-down and a vertical task navigator; first used for quotation, Article and purchase order. Navigation context stays distinct from owner-reported progress.                                                                          | UI only, existing owner states      | in progress |
| 3a  | **Partner detail.** Record layout with a task navigator; partner, terms and address cards; help in the help panel; edit addresses and add the missing role (#525) with readback; latest sales and purchase orders from their owners' filters; documents. Quotations per customer wait for a customer filter on the Sales quotation list. | erp4us#525, Sales, Procurement      | done        |
| 3b  | **Sales order and purchase order details.** Compact process strip (quotation → order → reservation → shipment; proposal → order → receipt) with owner-reported states only; facts grid; customer and supplier as links; allocation as an explicit next step; tables scroll inside their cards on phones.                                 | erp4us#512, Sales, Procurement      | in review   |
| 4   | **Physical stock counts.** Counts per warehouse with central search, count entry and variance reconciliation.                                                                                                                                                                                                                            | erp4us#574                          | planned     |
| 5   | **Identity and session (System administration, #191).** Users and organizations from the scoped identity directory; actor names in document and record activity; warn before the verified session expires.                                                                                                                               | erp4us#616                          | planned     |
| 6   | **Catalog facets.** Facet counts for classified Article search.                                                                                                                                                                                                                                                                          | erp4us#550, #551                    | planned     |
| 7   | **Operations and Diagnostics v2 (#191).** Runtime v2 observations, service catalog, MongoDB and NATS views; restart preview where authorized.                                                                                                                                                                                            | erp4us#612, #614, #619              | planned     |
| 8   | **Smaller owner gaps.** Partial-delivery order create and confirm; supplier catalog import and browse; supplier mail evidence on purchase order documents; purchase line lifecycle; delivery reliability explanation.                                                                                                                    | erp4us#597, #525, #624, Procurement | planned     |
| 9   | **Measured manufacturing.** Measured definitions, planned yield, requirement preview, measured run completion and exact stock.                                                                                                                                                                                                           | erp4us#605, #607, #609              | later       |

Not planned until owner contracts exist: AI and agent management beyond the
existing model policy, Solution Designer and Change Management (#191, #189),
invoices, delivery notes and service orders.
