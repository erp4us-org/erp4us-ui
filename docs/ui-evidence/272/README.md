# Partial shipment and backorder — Workspace evidence (#272)

[Desktop backorder after the first dispatch](desktop-backorder.png) shows the
running Angular mock profile with the shared NovaMotion `partial-fulfillment`
scenario (UI `ab904b00c99f2dea5279c788ad82c674a4e67b40`, Chromium, English,
light, 1440 × 900). The scoped route is
`/sales/orders/00000000-0000-4000-8000-000000027201` in NovaMotion Assembly and
Distribution. The initial capture is scrolled to the fulfillment decision.

1. In **NovaMotion simulation**, choose **partial-fulfillment**, apply the
   reset, and open **SO-00000272**. The first line asks for 10 EA. Inventory
   evidence is unknown until it reads back a position; the other line asks
   for 3 EA. For classic navigation, use **Sales orders → Order ID** with
   the order ID above. The existing global goal remains the only general
   search.
2. Choose **SHIPPING** and explicitly allocate the available stock for each
   line. Review and post 6 EA for `NM-1000`. The table reads 6 dispatched,
   4 remaining, 4 backordered; the `NM-2000` line still holds 3 EA.
3. Choose **Receive stock from another warehouse**, select **SOURCE** and
   bin A at each warehouse, then review and post 4 EA. The receipt is linked
   to Inventory's transfer journal. Return to this order line: its dispatch
   and backorder figures have not changed. Review and post the allocation
   of 4 EA, then separately review and post the second dispatch. The first
   line now reads 10 dispatched and zero remaining; the other line still
   holds 3 EA.
4. Open the first dispatch journal link. The historical entry shows 6 EA
   dispatched and 4 EA still backordered immediately after that posting.
   The table still shows the current position. If the posting is unconfirmed,
   check the exact journal before retrying the same reviewed command. Opening
   the bookmark is a read.

The [object detail](../../design/page-patterns/object-detail.svg) and
[process](../../design/page-patterns/process.svg) patterns keep the order
reference and its evidence above the next action. The existing shared table
scrolls on narrow screens so the quantity headings stay associated with
their cells. The line decision and receipt stay below the comparison;
journal links move keyboard focus to the exact posting. The owner offers
UUID-only lookup for this separately stored order type and no order-wide
fulfillment journal list: use the scoped bookmark for later access to a
specific posting.

The simulator and browser fixtures demonstrate presentation and interaction.
The [first pinned owner run's artifact](https://github.com/erp4us-org/erp4us-ui/actions/runs/49164509087/artifacts/16697817866)
contains `catalog-partial-live-backorder.png`: real Sales and Inventory had
recorded 6 EA dispatched, 4 EA backordered and the second line's intact hold.
That run stopped at the receipt-bin test locator.
The [draft PR](https://github.com/erp4us-org/erp4us-ui/pull/273) tracks the
full pinned Sales/Inventory/MongoDB browser proof and screenshots
(`catalog-partial-live-*.png` in the `pinned-article` artifact), along with the
remaining joined HTTPS/OIDC gap.
