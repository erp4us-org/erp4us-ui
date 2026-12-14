# Managed Kanban in the warehouse workspace

These are screenshots of the running Angular mock profile and NovaMotion's
`kanban` scenario in isolated loopback Chromium. See [capture metadata](capture.json)
for the source revision, routes, viewports and locale. All names, balances,
requests and movements here are synthetic.

| Running view | What to check |
| --- | --- |
| [Desktop request queue](desktop-queue.png) | The status filter sits above the table; the shared Workspace goal and company/organization stay in the header. Each row opens the exact scoped request. |
| [Desktop refill review](desktop-review.png) | The source shows 1800 EA physical, 200 EA held and 1600 EA free. The destination has no recorded balance and uses stock revision 0 for the reviewed receipt. Both snapshots are selected; the next action posts 1000 EA. |
| [Mobile posted refill](mobile-completed.png) | The posted quantity and journal links are separate from the current bin balances. The source retains 200 EA held and 600 EA free; the destination records 1000 EA. The status footer remains visible. |

## Walk through the task

1. Run `npm run start:mock`, open **NovaMotion simulation**, choose `kanban` and
   apply the reset. Sign in through **Local demo access** with the simulated
   provider.
2. From **Warehouses**, open **Kanban replenishment**, or submit **Open Kanban
   replenishment** in the shared Workspace goal. Open the scenario's scoped
   ferrule point bookmark, or choose **Set up a replenishment point** and select
   `CENTRAL / RACK-01` and `LINE / LINE-02`, `NM-FERRULE` revision `A`, and `1000`
   EA. Review and save the point.
3. Use **Review empty-container signal**, then **Signal empty container**.
   The signal changes no stock. On the scoped request, use **Review current bin
   snapshots**, select both snapshots, then **Review refill** and **Post reviewed
   refill**. Inspect the recorded movement and the current balances.
4. Open **Replenishment requests** and switch the filter between
   **Outstanding** and **Completed**. A later empty-container occurrence is a
   separate signal. In this example the source has only 600 EA free after the
   first refill, so it cannot supply a second full container.

The [list pattern](../../design/page-patterns/list.svg) puts contextual filters
immediately above the list. This view uses the one Workspace goal rather than
the illustrative list search field, and preserves Inventory's fixed UUID
continuation and sort. The [object detail pattern](../../design/page-patterns/object-detail.svg)
leads with the SKU, recorded status and frozen terms; both reviewed positions
remain visible together on desktop and stack on mobile. Exact IDs stay in
record references. There is no point directory in the owner contract, so a
point without requests must be reopened through its bookmark or exact reference.

The Playwright fixtures exercise keyboard review and focus return, a denied
readback during uncertain signal recovery, stale fulfillment and viewport
width. The mobile scoped view is also checked with axe. These checks cover UI
behavior; see the PR for the separate real Inventory browser lane and its run
status.
