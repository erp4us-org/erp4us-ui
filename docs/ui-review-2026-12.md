# Page review against the Workspace vision (December 2026)

A walk through every main page in the mock sandbox (`npm run start:mock`,
normal scenario, 1440 px, English), compared with the
[design guide](design/README.md), the integrated Workspace
([erp4us#191](https://github.com/erp4us-org/erp4us/issues/191)) and the process
and task navigators ([erp4us#512](https://github.com/erp4us-org/erp4us/issues/512)).
It records what to rework; [the roadmap](roadmap.md) orders the work.

## Cross-cutting findings

1. **Detail pages are stacks of single-column cards.** Partner, sales order,
   quotation, purchase order and document details list facts top to bottom on
   a 1,000 px wide card. Labels and values are far apart, and the page never
   shows what the record is connected to. The object-detail pattern asks for
   decision facts first and grouped related evidence. Rework: a header with
   reference, name and status; a two-column grid of fact groups on wide
   screens; and a **Related records** group that uses existing owner filters
   (customer orders and quotations, supplier purchase orders, Article BOMs and
   stock).
2. **Help text sits inside the data.** The partner profile explains "role" and
   "revision" under each value, and other pages carry paragraphs of owner
   caveats above their tables. Move glossary text into the help panel or a
   tooltip on the label. Keep only caveats that change the decision, in one
   short line.
3. **Record headers are inconsistent.** Some details have breadcrumbs (partner,
   purchase order, BOM, document), others a process strip (sales order,
   quotation, BOM), and the purchase order has neither a strip nor a secondary
   navigation. Use one header contract: breadcrumb to the list, title, a
   subtitle with the reference, a status label, and primary actions on the
   right. Use the horizontal process strip from #512 where the record belongs
   to a flow.
4. **No process or task navigation yet.** The horizontal strip is a row of
   links with text pills. It is not the compact, icon-first strip with
   drill-down from #512, and no page uses a vertical task navigator. Records
   with several sections (partner, Article, quotation, purchase order) should
   get the vertical navigator alongside the work. It must keep owner-reported
   state separate from local completeness.
5. **Navigation actions look like commands.** "Open supplier profile" and
   "Open Article" are button-styled links inside fact lists and table cells.
   Render destinations as links in the related-records group or as row links;
   keep buttons for commands.
6. **Module landing pages are forms, not overviews.** _Manufacturing_ opens on
   a gross-requirement calculator. The Workspace home gives two thirds of its
   space to "Tasks are unavailable" and "Favorites are unavailable". The
   overview pattern asks for decisions and exceptions of the current scope,
   each linked to evidence. Until owners provide task projections, landing
   pages should show the module's lists and recent owner records, and fold
   unavailable panels into one short line.
7. **Empty states don't offer the next step.** An empty Documents section
   shows only "Refresh documents". With the attach grant it should lead with
   "Add document"; refresh belongs in a quiet secondary position.
8. **Labels and grouping.** The Sales orders table puts the order number under
   a "Customer" header. The rail uses the same icon for Master data and
   Warehouses. The Sales module is still named "Sales orders" although it also
   holds quotations.
9. **Administration** follows the overview pattern well (owner-backed cards,
   missing interfaces linked to requirements). It is the reference for the
   other module landings.

## Page notes

| Page                       | Rework                                                                                                                                                |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace home             | Keep the centered prompt; replace the two unavailable cards with recent owner records and module shortcuts; one line for unavailable tasks/favorites. |
| Products (catalog)         | Good list. Move the intro sentence to help; columns header "SKU · Name" fine.                                                                         |
| Article detail             | Vertical task navigator (master data → classification → attributes → procurement → documents); related BOMs, stock, open purchase and sales orders.   |
| Business partners / detail | Grid of profile, terms and addresses; edit addresses and roles (#525); related orders, quotations, purchase orders; documents with "Add document".    |
| Warehouses, Kanban         | Needs the kanban mock scenario for review; owner states are already distinct. Review in the next pass.                                                |
| Manufacturing              | Turn the landing into an overview (BOM explorer, stock runs, shortages); the calculator becomes one task.                                             |
| BOM explorer / revision    | Process strip fits; move "Released revisions are immutable" and similar caveats to help; component lines as a table.                                  |
| Purchase orders / detail   | Add the process strip (proposal → order → receipts); supplier and Articles as related records; lines table without buttons in cells.                  |
| Sales orders / detail      | Fix the first column header; related quotation, reservation and shipment in the process strip; facts grid.                                            |
| Sales quotations           | New in #293; adopt the shared header and facts grid when they land.                                                                                   |
| Documents / detail         | Facts grid; actions in the header; linked records named by their reference (PO-…, partner name) instead of the kind.                                  |
| Administration             | Reference overview; tab row wraps to two lines at 1440 px, consider the vertical navigator.                                                           |

## Order of work

1. Shared building blocks: record header, facts grid, related-records group, compact process strip and vertical task navigator (#512).
2. Partner detail (user priority), then Sales order, Purchase order, Article.
3. Module landings: Workspace home and Manufacturing as overviews.
4. Help text into the help panel across pages; empty states with the next step.
