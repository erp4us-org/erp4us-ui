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

## Goal 1: quotation to shipment

The [project roadmap](../ROADMAP.md) and the
[central roadmap](https://github.com/erp4us-org/erp4us/blob/main/ROADMAP.md)
set the priority: a small machine builder runs quotation → order → purchase →
goods receipt → shipment, mostly by talking to the assistant. UI work for this
goal comes first; the slices below follow afterwards. Each step is wired only
where its owner contract exists.

| #   | Work                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Issues                       | Owner dependency                            | State   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------- | ------- |
| G1  | **Order overview.** On the sales order: what is reserved, what is missing (material plan shortages) and what is ordered, each linked to its evidence.                                                                                                                                                                                                                                                                                                                  | #300, erp4us#639, erp4us#640 | Reservation and material plan reads exist   | done    |
| G2  | **Assistant-first start page.** One input with answers that name their sources and the next action; unavailable tasks and favorites fold into one line; recent owner records and the Goal 1 steps as shortcuts.                                                                                                                                                                                                                                                        | #298, erp4us#642             | Workspace goals and evidence exist          | done    |
| G3  | **Receipt and shipment views.** Reachable from the order and purchase order: receipt checkpoint and shipment review with the process strip; delivery note when Fulfillment provides it.                                                                                                                                                                                                                                                                                | #300, #360, erp4us#641       | Ship from reserved stock with delivery note | done    |
| G4  | **Multi-line quotation and order.** Lines editor, totals per line and document, one currency per document. Quotations read and edit several lines with discounts and open the owner PDF (#322, stage 2). Orders read all lines, totals, delivery date, cancellation and the order confirmation PDF, change quantities, lines and delivery date or cancel with a reason; add catalog-priced lines; quotations convert as a whole with an optional delivery date (#334). | #300, #320, #334, erp4us#657 | Sales orders 1–50 lines exist (erp4us#657)  | done    |
| G5  | **Confirm assistant-prepared actions.** Review view for a prepared quotation, order, purchase order, receipt or shipment; nothing is written before confirmation; the result links to the record.                                                                                                                                                                                                                                                                      | #299, erp4us#643             | Waiting for erp4us#643                      | blocked |

## Slices

The [December page review](ui-review-2026-12.md) lists what each page needs
against the Workspace vision. Slices 3 and 3a build its shared blocks first
(record header, facts grid, related records, process and task navigators).

| #   | Slice                                                                                                                                                                                                                                                                                                                                                                                    | Owner basis                         | State       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ----------- |
| 1   | **Central search foundation.** Per-page link mode and grant-gated page search; fix search on Warehouses, Kanban and Purchase orders; BOM navigation race; `Find purchase orders` / `Bestellungen finden` and bare `PO-…` numbers; consistent German goal prefixes; search state in links where the page accepts it.                                                                      | existing                            | done        |
| 2   | **Sales quotations.** Directory with central search and `SQ-`/number lookup, detail, draft edit, issue, accept, decline, convert to order (several lines and an optional delivery date since #352); documents on the quotation.                                                                                                                                                          | erp4us#541, Documents 1.2.0         | done        |
| 3   | **Process and task navigators (#512).** Descriptor-driven compact horizontal process strip with drill-down and a vertical task navigator; first used for quotation, Article and purchase order. Navigation context stays distinct from owner-reported progress.                                                                                                                          | UI only, existing owner states      | done        |
| 3a  | **Partner detail.** Record layout with a task navigator; partner, terms and address cards; help in the help panel; edit addresses and add the missing role (#525) with readback; latest sales and purchase orders from their owners' filters; documents. Quotations per customer wait for a customer filter on the Sales quotation list.                                                 | erp4us#525, Sales, Procurement      | done        |
| 3b  | **Sales order and purchase order details.** Compact process strip (quotation → order → reservation → shipment; proposal → order → receipt) with owner-reported states only; facts grid; customer and supplier as links; allocation as an explicit next step; tables scroll inside their cards on phones.                                                                                 | erp4us#512, Sales, Procurement      | done        |
| 3c  | **Article commercial facts.** Kind, sales and purchase price per EA, preferred supplier and lead time on the Article; grant-gated edit with revision readback.                                                                                                                                                                                                                           | erp4us#647                          | done        |
| 4   | **Physical stock counts.** _(after Goal 1)_ Counts per warehouse: count entry against the owner snapshot and reviewed variance adjustment on the warehouse page.                                                                                                                                                                                                                         | erp4us#574                          | done        |
| 5   | **Identity and session (System administration, #191).** _(after Goal 1)_ Users and organizations from the scoped identity directory (read-only, done); the status footer warns before the verified session expires (done). Actor names in document and record activity need an owner name read for record readers; the directory is limited to administrators.                           | erp4us#616                          | in progress |
| 6   | **Catalog facets.** _(after Goal 1)_ Facet counts for classified Article search: value counts, recorded ranges and values recorded or missing for the applied attribute filters.                                                                                                                                                                                                         | erp4us#550, #551                    | done        |
| 7   | **Operations and Diagnostics v2 (#191).** _(after Goal 1)_ Runtime v2 replicas and release record (done); service catalog, MongoDB and NATS views (done, v1 reads); diagnostic logs v2 (done); restart preview blocked: no owner read provides the required `deployment_id`.                                                                                                             | erp4us#612, #614, #619              | done        |
| 8   | **Smaller owner gaps.** Partial-delivery order create and confirm (done); supplier catalog bindings from the price-list preview (done); supplier mail and PDF text on purchase order documents (done). Purchase line lifecycle and the delivery reliability explanation wait: both are operator-enabled local proofs or proposed contracts, and the lifecycle read reports no state yet. | erp4us#597, #525, #624, Procurement | in progress |
| 9   | **Measured manufacturing.** _(after Goal 1)_ Read measured definitions and preview the gross input (done); set a missing planned yield (done); record measured run actuals, post them to stock and read exact KG balances (done); release an absent definition (done).                                                                                                                   | erp4us#605, #607, #609              | done        |
| 10  | **Order purchasing.** On a confirmed Sales order: what is missing per part, the purchase proposal per preferred supplier with unresolved parts, drafts from the proposal, and issue or cancel of those purchase orders (done); purchase orders for Sales orders with the overdue filter on Purchase orders (done).                                                                       | erp4us#660                          | done        |

## Central milestones

The central roadmap maps work to 16 functional milestones and four workstreams
([strategic tracker erp4us#322](https://github.com/erp4us-org/erp4us/issues/322),
milestone map in [erp4us#515](https://github.com/erp4us-org/erp4us/pull/515)).
Workspace work belongs to workstream **X03 – Workspace, UX & AI**; a UI issue
carries the `roadmap:<code>` label of its primary milestone and links the
owning requirement. The rows above map as follows:

| Code | Central milestone                         | UI rows                              |
| ---- | ----------------------------------------- | ------------------------------------ |
| 01   | Quantities, Units, Prices & Currencies    | 9                                    |
| 02   | Master Data, Articles & Business Partners | 3a, 3c, 6                            |
| 03   | Inventory, Stock & Warehouse Management   | G3, 4                                |
| 04   | Sales, Quotations & Orders                | G1, G4, 2, 3b                        |
| 05   | Procurement & Supplier Management         | G3, 3b, 8, 10                        |
| 06   | Manufacturing, BOM & Production           | 9                                    |
| 07   | Fulfillment, Shipping & Delivery          | G1, G3, 8                            |
| X02  | Platform, Delivery & Operations           | 5, 7                                 |
| X03  | Workspace, UX & AI                        | G2, G5, 1, 3 and every page standard |

Not planned until owner contracts exist: AI and agent management beyond the
existing model policy, Solution Designer and Change Management (#191, #189),
invoices, delivery notes and service orders.
