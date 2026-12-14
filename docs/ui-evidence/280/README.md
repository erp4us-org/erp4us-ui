# Stage 06 — stockable production runs

Use the [NovaMotion mock sandbox](../../../README.md#mock-first-ui-development)
and select **stock-runs**. In the verified NovaMotion operations scope:

1. Open **Manufacturing → Stockable production runs → BOM Explorer**. Browse
   released BOMs or find `CUT-BLANK` in the shared Workspace goal.
2. Open `CUT-BLANK/A` and choose **Record production actuals**. In **Machining
   warehouse → Shaft cell**, enter 10 planned, 10 `RAW-BAR`, 10 `Z-CAP`,
   7 good and 3 unexplained. Review the saved BOM pin and quantities before
   recording. At this point raw stock stays at 10 of each and there is no
   blank balance.
3. Review and post with the Inventory grant. The bin now has 0 bars, 0 caps
   and 7 `CUT-BLANK/A`. Inventory's journal shows two debits and one credit.
4. Open `FINISHED-SHAFT/B` and record 7 planned, 7 `CUT-BLANK/A`, 7 good
   and 0 unexplained in the same bin. Post separately. `CUT-BLANK/A` now
   has 0 and `FINISHED-SHAFT/B` has 7. The first run's scoped link still
   shows its original posting; the current blank balance is 0.

The [list pattern](../../design/page-patterns/list.svg) is implemented by
the shared BOM Explorer filters, owner cursor and results. The
[object detail pattern](../../design/page-patterns/object-detail.svg) informs
the separate recorded and posted states, business references above the
technical IDs, and the shared stock and journal tables. The start view points
to the existing BOM directory and has a disclosed exact-ID recovery control:
the pinned owner has no standalone run directory. On narrow screens the
shared table scroll control keeps the native headers, the actuals fields
wrap within the page and the shortfall label wraps before squeezing other
values.

## Evidence

These captures are from the running Angular mock build and the `stock-runs`
scenario. See [capture metadata](capture.json) for the UI revision, routes,
viewports and locale.

| Running view | What to check |
| --- | --- |
| [Released BOMs](released-boms.png) | The existing directory filters the released revisions, with search in the shared Workspace goal. |
| [Completion review](actuals-review.png) | The bin, BOM pin, measured inputs, 7 good pieces and 3 unexplained are visible before recording. |
| [Posted blank stock and journal](blank-posted.png) | Separate stock and movement tables show 7 free blanks, two input debits and one output credit. |
| [Posted shaft on mobile](shaft-posted-mobile.png) | The two owner statuses, pinned revision and readable bin appear in a 390 px viewport. |

`ERP4US_STOCK_RUN_MOCK_E2E=1 npm run test:e2e -- tests/stock-run.spec.ts --grep 'mock profile:' --workers=1`
runs the sandbox walkthrough and captures the released BOM directory,
completion review, posted blanks and a 390 px posted-shaft detail.
The `stock-run-browser-*` artifact from `pinned-stock-runs` collects these
mock screenshots and the separately labeled real-owner captures. Each
capture includes the running UI revision, route, viewport, locale and setup.

`npm run test:e2e -- tests/stock-run.spec.ts --grep 'fixture:'` exercises
keyboard review/focus return, missing shortfall, original completion replay,
denied readback, conflict recovery, the German view, scope change and mobile
axe checks. The pinned real-owner rehearsal uses separate signed supervisor
and poster roles. It seeds only opening stock, uses public owner APIs for
placement and the two production writes, then compares fresh balances and
journal entries. It also checks denied posting, foreign-scope reads, a lost
acknowledgment after a real commit, and replay with the same run ID.

The proof is for whole-EA free stock in one bin. An unexplained output
shortfall is neither a physical debit nor a disposition. Exact mass,
residue, costing and genealogy remain in
[erp4us#441](https://github.com/erp4us-org/erp4us/issues/441) and subsequent
owner work. The changed flow has not been qualified on a joined static
HTTPS/OIDC installation.
