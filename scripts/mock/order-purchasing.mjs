import { syntheticPdf } from './quotations.mjs';
// Purchasing for a confirmed Sales order (erp4us#660) in the NovaMotion
// simulation: availability, the proposal per preferred supplier, drafts,
// and issue or cancellation of the order purchase orders. Synthetic only.
const root = '/v1/procurement';
const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const ea = (value) => ({ value: String(value), unit: 'EA' });
const eur = (amount) => ({ amount, currency: 'EUR' });

export const orderPurchasingPermissions = [
  'procurement.purchase-order.confirmation.write',
  'procurement.purchase-order.draft.write',
  'procurement.purchase-order.issue',
];

export function orderPurchasingPermission(method, path) {
  // Inventory's receipts of a purchase order (erp4us#664, names #748).
  if (
    method === 'GET' &&
    path.startsWith('/v1/inventory/purchase-orders/') &&
    path.endsWith('/receipts')
  )
    return ['inventory.reservation.read'];
  if (
    !path.startsWith(`${root}/sales-orders/`) &&
    !path.startsWith(`${root}/order-purchase-orders`) &&
    !path.startsWith(`${root}/reorder-`)
  )
    return null;
  const read = ['procurement.purchase-order.read'];
  const reorder = [
    ...read,
    'inventory.reservation.read',
    'master-data.article.read',
    'master-data.partner.read',
  ];
  if (path === `${root}/reorder-proposal`) return reorder;
  if (method === 'POST' && path.endsWith('/supplier-confirmation'))
    return [...read, 'procurement.purchase-order.confirmation.write'];
  if (path === `${root}/reorder-purchase-orders`)
    return [...reorder, 'procurement.purchase-order.draft.write'];
  if (method === 'POST' && path === `${root}/order-purchase-orders`)
    return [
      'procurement.purchase-order.draft.write',
      'master-data.article.read',
      'master-data.partner.read',
    ];
  if (method === 'GET') {
    if (path.endsWith('/availability'))
      return [...read, 'inventory.reservation.read'];
    if (path.endsWith('/purchase-proposal'))
      return [
        ...read,
        'inventory.reservation.read',
        'master-data.article.read',
        'master-data.partner.read',
      ];
    return read;
  }
  if (path.endsWith('/purchase-orders'))
    return [
      ...read,
      'inventory.reservation.read',
      'master-data.article.read',
      'master-data.partner.read',
      'procurement.purchase-order.draft.write',
    ];
  return [...read, 'procurement.purchase-order.issue'];
}

/** `order` is the confirmed multi-line Sales order of the scenario; the
 * first line has a preferred supplier and price, the second has none. */
// Procurement records who issued or cancelled, with the name from the token
// (erp4us#699).
// `versionOf(sku)` is the article version a new line orders (erp4us#753).
export function createOrderPurchasingScenario(
  order,
  supplier,
  today,
  actor,
  versionOf = () => null,
  serviceOrder,
) {
  const by = (key) => ({
    ...(actor?.actor_id ? { [key]: actor.actor_id } : {}),
    ...(actor?.display_name ? { [`${key}_name`]: actor.display_name } : {}),
  });
  const [bought, unpriced] = order.lines;
  const reserved = 2;
  const price = '92';
  const lead = 14;
  const purchaseOrders = [];
  const commands = new Map();
  let sequence = 900;
  const addDays = (days) =>
    new Date(Date.parse(`${today}T00:00:00Z`) + days * 864e5)
      .toISOString()
      .slice(0, 10);
  const counted = (state) =>
    purchaseOrders
      .filter(
        (entry) => entry.state === state && entry.sales_order_id === order.id,
      )
      .reduce((sum, entry) => sum + Number(entry.lines[0].quantity.value), 0);
  const missingBought = () =>
    Math.max(
      0,
      Number(bought.quantity.value) -
        reserved -
        counted('draft') -
        counted('issued'),
    );
  const availability = () => ({
    sales_order_id: order.id,
    order_state: 'active',
    sales_revision: order.revision,
    blocked: false,
    parts: [
      {
        sku: bought.sku,
        product_revision: bought.product_revision,
        line_ids: [bought.id],
        needed: ea(bought.quantity.value),
        in_stock: ea(12),
        available: ea(4),
        reserved: ea(reserved),
        drafted: ea(counted('draft')),
        ordered: ea(counted('issued')),
        missing: ea(missingBought()),
      },
      {
        sku: unpriced.sku,
        product_revision: unpriced.product_revision,
        line_ids: [unpriced.id],
        needed: ea(unpriced.quantity.value),
        in_stock: null,
        available: ea(0),
        reserved: ea(0),
        drafted: ea(0),
        ordered: ea(0),
        missing: ea(unpriced.quantity.value),
      },
    ],
  });
  const line = (pieces) => ({
    sku: bought.sku,
    product_revision: bought.product_revision,
    name: bought.name,
    quantity: ea(pieces),
    unit_price: { ...eur(price), per: ea(1) },
    net: eur((pieces * Number(price)).toFixed(2)),
    lead_time_days: lead,
    supplier_article_number: 'VD-DM24-250',
  });
  const proposal = () => {
    const pieces = missingBought();
    return {
      sales_order_id: order.id,
      sales_revision: order.revision,
      purchase_orders: pieces
        ? [
            {
              supplier,
              currency: 'EUR',
              expected_date: addDays(lead),
              total: eur((pieces * Number(price)).toFixed(2)),
              lines: [line(pieces)],
            },
          ]
        : [],
      unresolved: [
        {
          sku: unpriced.sku,
          product_revision: unpriced.product_revision,
          name: unpriced.name,
          missing: ea(unpriced.quantity.value),
          reason: 'no_purchase_price',
        },
      ],
    };
  };
  // One purchase order for stock, partly received in two receipts: the
  // first booked by a colleague, the second by the signed-in user.
  const received = {
    purchase_order_id: id(801),
    purchase_order_number: 'PO-00000801',
    sales_order_id: null,
    revision: 4,
    state: 'partly_received',
    supplier,
    currency: 'EUR',
    total: eur('1290.00'),
    expected_date: addDays(-2),
    lines: [
      {
        ...line(10),
        line_id: id(8011),
        received: ea(10),
      },
      {
        sku: 'NM-ENDPLATE',
        product_revision: 'A',
        name: 'Motor mounting end plate',
        quantity: ea(20),
        unit_price: { ...eur('18.50'), per: ea(1) },
        net: eur('370.00'),
        lead_time_days: 7,
        line_id: id(8012),
        received: ea(12),
      },
    ],
    created_at: `${addDays(-16)}T08:30:00Z`,
    issued_at: `${addDays(-16)}T09:10:00Z`,
    ...by('issued_by'),
    confirmation: {
      delivery_date: addDays(-2),
      supplier_reference: 'VD-AB-55120',
      confirmed_at: `${addDays(-15)}T13:00:00Z`,
      lines: [],
    },
    cancellation: null,
  };
  purchaseOrders.push(received);
  // Two unconfirmed orders; one has also missed its delivery date.
  for (const [number, days] of [
    [802, -1],
    [803, 4],
  ]) {
    const item = line(number === 802 ? 10 : 5);
    purchaseOrders.push({
      purchase_order_id: id(number),
      purchase_order_number: `PO-${String(number).padStart(8, '0')}`,
      sales_order_id: null,
      revision: 2,
      state: 'issued',
      supplier,
      currency: 'EUR',
      total: item.net,
      expected_date: addDays(days),
      lines: [{ ...item, line_id: id(number * 10 + 1), received: ea(0) }],
      created_at: `${addDays(days - lead)}T08:30:00Z`,
      issued_at: `${addDays(days - lead)}T09:10:00Z`,
      ...by('issued_by'),
      confirmation: null,
      cancellation: null,
    });
  }
  // Capture the ordered versions before creating Inventory's receipt snapshots.
  const stamp = () => {
    for (const entry of purchaseOrders)
      for (const entryLine of entry.lines)
        if (entryLine.sku && !('article_version' in entryLine))
          entryLine.article_version = versionOf(entryLine.sku);
  };
  stamp();
  const colleague = {
    recorded_by: id(951),
    recorded_by_name: 'Jonas Weber',
  };
  const receiptArticle = (entryLine) => ({
    line_id: entryLine.line_id,
    sku: entryLine.sku,
    product_revision: entryLine.product_revision,
    ...(entryLine.article_version && {
      article_version: entryLine.article_version,
    }),
  });
  const receiptLine = (entryLine, quantity, total) => ({
    ...receiptArticle(entryLine),
    quantity: ea(quantity),
    received_total: ea(total),
    ordered: entryLine.quantity,
  });
  const [first, second] = received.lines;
  const receipts = new Map([
    [
      received.purchase_order_id,
      [
        {
          receipt_id: id(8101),
          purchase_order_id: received.purchase_order_id,
          purchase_order_number: received.purchase_order_number,
          recorded_at: `${addDays(-3)}T07:45:00Z`,
          ...colleague,
          lines: [receiptLine(first, 6, 6), receiptLine(second, 12, 12)],
          allocations: [],
        },
        {
          receipt_id: id(8102),
          purchase_order_id: received.purchase_order_id,
          purchase_order_number: received.purchase_order_number,
          recorded_at: `${addDays(-1)}T10:20:00Z`,
          ...by('recorded_by'),
          lines: [receiptLine(first, 4, 10)],
          allocations: [],
        },
      ],
    ],
  ]);
  const receiptView = (entry) => ({
    purchase_order_id: entry.purchase_order_id,
    purchase_order_number: entry.purchase_order_number,
    sales_order_id: entry.sales_order_id,
    state:
      entry.state === 'received'
        ? 'received'
        : entry.state === 'cancelled'
          ? 'cancelled'
          : 'open',
    expected_date: entry.confirmation?.delivery_date ?? entry.expected_date,
    lines: entry.lines.map((entryLine) => ({
      ...receiptArticle(entryLine),
      ordered: entryLine.quantity,
      received: entryLine.received,
      open: ea(
        Number(entryLine.quantity.value) - Number(entryLine.received.value),
      ),
    })),
    receipts: receipts.get(entry.purchase_order_id) ?? [],
  });
  const otherVersionLines = (sku, versionId) => {
    const items = purchaseOrders
      .filter((entry) =>
        ['draft', 'issued', 'partly_received'].includes(entry.state),
      )
      .flatMap((entry) =>
        entry.lines
          .filter(
            (entryLine) =>
              entryLine.sku === sku &&
              entryLine.article_version?.version_id !== versionId &&
              Number(entryLine.received?.value ?? 0) <
                Number(entryLine.quantity.value),
          )
          .map((entryLine) => ({
            purchase_order_id: entry.purchase_order_id,
            purchase_order_number: entry.purchase_order_number,
            state: entry.state,
            supplier: entry.supplier,
            line_id: entryLine.line_id,
            name: entryLine.name,
            quantity: entryLine.quantity,
            received: entryLine.received ?? ea(0),
            article_version: entryLine.article_version ?? null,
          })),
      );
    return { items, truncated: false };
  };
  const open = (entry) => ['issued', 'partly_received'].includes(entry.state);
  const unconfirmed = (entry) => open(entry) && !entry.confirmation;
  const view = (entry) => {
    stamp();
    return {
      ...entry,
      overdue:
        open(entry) &&
        (entry.confirmation?.delivery_date ?? entry.expected_date) < today,
    };
  };
  const find = (path) =>
    purchaseOrders.find((entry) =>
      path.startsWith(
        `${root}/order-purchase-orders/${entry.purchase_order_id}`,
      ),
    );

  // Reorder to the minimum stock (erp4us#717/#720): one sensor below its
  // minimum from the same supplier, one cable ferrule without a supplier.
  const sensor = { sku: 'NM-SENSOR', name: 'Inductive sensor M12' };
  const sensorPrice = '18.5';
  const onOrder = () =>
    purchaseOrders
      .filter(
        (entry) =>
          entry.state === 'draft' ||
          entry.state === 'issued' ||
          entry.state === 'partly_received',
      )
      .flatMap((entry) => entry.lines)
      .filter((entryLine) => entryLine.sku === sensor.sku)
      .reduce((sum, entryLine) => sum + Number(entryLine.quantity.value), 0);
  const reorderProposal = () => {
    const pieces = Math.max(0, 40 - 6 - onOrder() + 4);
    const sensorLine = {
      sku: sensor.sku,
      product_revision: 'A',
      name: sensor.name,
      quantity: ea(pieces),
      unit_price: { ...eur(sensorPrice), per: ea(1) },
      net: eur((pieces * Number(sensorPrice)).toFixed(2)),
      lead_time_days: 10,
      supplier_article_number: 'VD-IS-M12',
    };
    return {
      complete: true,
      articles: [
        ...(pieces
          ? [
              {
                sku: sensor.sku,
                product_revision: 'A',
                name: sensor.name,
                minimum_stock: ea(40),
                available: ea(6),
                on_order: ea(onOrder()),
                waiting: ea(4),
                reorder: ea(pieces),
              },
            ]
          : []),
        {
          sku: 'NM-FERRULE',
          product_revision: null,
          name: 'Cable ferrule',
          minimum_stock: ea(500),
          available: ea(120),
          on_order: ea(0),
          waiting: ea(0),
          reorder: ea(380),
        },
      ],
      purchase_orders: pieces
        ? [
            {
              supplier,
              currency: 'EUR',
              expected_date: addDays(10),
              total: sensorLine.net,
              lines: [sensorLine],
            },
          ]
        : [],
      unresolved: [
        {
          sku: 'NM-FERRULE',
          product_revision: null,
          name: 'Cable ferrule',
          missing: ea(380),
          reason: 'no_preferred_supplier',
        },
      ],
    };
  };
  const draftFor = (salesOrderId, proposed) => {
    sequence += 1;
    const entry = {
      purchase_order_id: id(sequence),
      purchase_order_number: null,
      sales_order_id: salesOrderId,
      revision: 1,
      state: 'draft',
      supplier: proposed.supplier,
      currency: 'EUR',
      total: proposed.total,
      expected_date: proposed.expected_date,
      lines: proposed.lines.map((entryLine, index) => ({
        ...entryLine,
        line_id: id(sequence * 10 + index),
        received: ea(0),
      })),
      created_at: `${today}T09:00:00Z`,
      issued_at: null,
      confirmation: null,
      cancellation: null,
    };
    purchaseOrders.push(entry);
    return entry;
  };

  return (method, path, query, body) => {
    stamp();
    if (
      method === 'GET' &&
      path === `${root}/order-purchase-orders/attention-today`
    )
      return {
        status: 200,
        json: {
          overdue: purchaseOrders.filter((entry) => view(entry).overdue).length,
          unconfirmed: purchaseOrders.filter(unconfirmed).length,
        },
      };
    if (
      method === 'GET' &&
      path === `${root}/order-purchase-orders:other-version-lines`
    )
      return query.get('sku') && query.get('version_id')
        ? {
            status: 200,
            json: otherVersionLines(query.get('sku'), query.get('version_id')),
          }
        : {
            status: 400,
            json: { type: 'about:blank', title: 'Bad Request', status: 400 },
          };
    if (path.startsWith('/v1/inventory/purchase-orders/')) {
      const entry = purchaseOrders.find(
        (item) =>
          path ===
            `/v1/inventory/purchase-orders/${item.purchase_order_id}/receipts` &&
          item.state !== 'draft' &&
          item.lines.every((entryLine) => entryLine.sku),
      );
      return entry
        ? { status: 200, json: receiptView(entry) }
        : {
            status: 404,
            json: { type: 'about:blank', title: 'Not Found', status: 404 },
          };
    }
    if (method === 'GET' && path === `${root}/reorder-proposal`)
      return { status: 200, json: reorderProposal() };
    if (method === 'POST' && path === `${root}/reorder-purchase-orders`) {
      const saved = commands.get(body?.command_id);
      if (saved) return { status: 200, json: saved };
      const proposed = reorderProposal();
      const result = {
        command_id: body?.command_id,
        purchase_orders: proposed.purchase_orders.map((entry) =>
          view(draftFor(null, entry)),
        ),
        unresolved: proposed.unresolved,
      };
      commands.set(body?.command_id, result);
      return { status: 201, json: result };
    }
    if (method === 'POST' && path === `${root}/order-purchase-orders`) {
      const saved = commands.get(body?.command_id);
      if (saved) return { status: 200, json: saved };
      const lines = Array.isArray(body?.lines) ? body.lines : [];
      if (
        body?.supplier_id !== supplier.id ||
        !lines.length ||
        lines.some(
          (entry) =>
            !/^[1-9]\d*$/.test(entry?.quantity?.value ?? '') ||
            (entry.sku
              ? entry.sku !== sensor.sku && !entry.unit_price
              : !entry.text || !entry.unit_price),
        )
      )
        return {
          status: 409,
          json: { type: 'about:blank', title: 'Conflict', status: 409 },
        };
      const priced = lines.map((entry) => {
        const amount = entry.unit_price?.amount ?? sensorPrice;
        const pieces = Number(entry.quantity.value);
        return {
          ...(entry.sku
            ? { sku: entry.sku, product_revision: 'A', name: sensor.name }
            : { name: entry.text }),
          quantity: ea(pieces),
          unit_price: { ...eur(amount), per: ea(1) },
          net: eur((pieces * Number(amount)).toFixed(2)),
          lead_time_days: entry.sku ? 10 : 0,
        };
      });
      const total = priced
        .reduce((sum, entry) => sum + Number(entry.net.amount), 0)
        .toFixed(2);
      const created = view(
        draftFor(null, {
          supplier,
          total: eur(total),
          expected_date: addDays(10),
          lines: priced,
        }),
      );
      commands.set(body?.command_id, created);
      return { status: 201, json: created };
    }
    // The motor on the commissioning order retains the customer's release
    // even after a later catalog release. Service hours never need stock.
    const motor = serviceOrder?.lines[0];
    if (
      method === 'GET' &&
      motor?.article_version &&
      path.startsWith(`${root}/sales-orders/${serviceOrder.id}/`)
    ) {
      const key = {
        sales_order_id: serviceOrder.id,
        sales_revision: serviceOrder.revision,
      };
      const part = {
        sku: motor.sku,
        product_revision: null,
        offered_version: motor.article_version,
        missing: motor.quantity,
      };
      if (path.endsWith('/availability'))
        return {
          status: 200,
          json: {
            ...key,
            order_state: 'active',
            blocked: false,
            parts: [
              {
                ...part,
                line_ids: [motor.id],
                needed: motor.quantity,
                in_stock: null,
                available: ea(0),
                reserved: ea(0),
                drafted: ea(0),
                ordered: ea(0),
              },
            ],
          },
        };
      if (path.endsWith('/purchase-proposal'))
        return {
          status: 200,
          json: {
            ...key,
            purchase_orders: [],
            unresolved: [
              { ...part, name: motor.name, reason: 'no_preferred_supplier' },
            ],
          },
        };
    }
    const own = path.startsWith(`${root}/sales-orders/${order.id}/`);
    if (path.startsWith(`${root}/sales-orders/`) && !own)
      return {
        status: 404,
        json: { type: 'about:blank', title: 'Not Found', status: 404 },
      };
    if (method === 'GET' && path.endsWith('/availability'))
      return { status: 200, json: availability() };
    if (method === 'GET' && path.endsWith('/purchase-proposal'))
      return { status: 200, json: proposal() };
    if (method === 'POST' && own && path.endsWith('/purchase-orders')) {
      const saved = commands.get(body?.command_id);
      if (saved) return { status: 200, json: saved };
      const created = proposal().purchase_orders.map((proposed) => {
        sequence += 1;
        const entry = {
          purchase_order_id: id(sequence),
          purchase_order_number: null,
          sales_order_id: order.id,
          revision: 1,
          state: 'draft',
          supplier: proposed.supplier,
          currency: 'EUR',
          total: proposed.total,
          expected_date: proposed.expected_date,
          lines: proposed.lines.map((entryLine, index) => ({
            ...entryLine,
            line_id: id(sequence * 10 + index),
          })),
          created_at: `${today}T09:00:00Z`,
          issued_at: null,
          cancellation: null,
        };
        purchaseOrders.push(entry);
        return view(entry);
      });
      const result = {
        sales_order_id: order.id,
        command_id: body?.command_id,
        purchase_orders: created,
        unresolved: proposal().unresolved,
      };
      commands.set(body?.command_id, result);
      return { status: 201, json: result };
    }
    if (method === 'GET' && path === `${root}/order-purchase-orders`) {
      const overdue = query.get('overdue') === 'true';
      const awaiting = query.get('unconfirmed') === 'true';
      const salesOrder = query.get('sales_order_id');
      const after = query.get('after') ?? '';
      const items = purchaseOrders
        .map(view)
        .filter(
          (entry) =>
            entry.purchase_order_id > after &&
            (!overdue || entry.overdue) &&
            (!awaiting || unconfirmed(entry)) &&
            (!salesOrder || entry.sales_order_id === salesOrder),
        )
        .sort((a, b) => a.purchase_order_id.localeCompare(b.purchase_order_id));
      const page = items.slice(0, Number(query.get('limit') ?? 50));
      return {
        status: 200,
        json: {
          items: page,
          next_cursor:
            items.length > page.length ? page.at(-1).purchase_order_id : null,
        },
      };
    }
    const entry = find(path);
    if (!entry)
      return {
        status: 404,
        json: { type: 'about:blank', title: 'Not Found', status: 404 },
      };
    if (method === 'GET' && path.endsWith('/pdf'))
      return entry.purchase_order_number
        ? {
            status: 200,
            pdf: syntheticPdf([
              `Purchase order ${entry.purchase_order_number}`,
              entry.supplier.name,
              ...entry.lines.map(
                (row) =>
                  `${row.quantity.value} EA ${row.sku ?? ''} ${row.name} ${row.supplier_article_number ?? ''}`,
              ),
            ]),
            name: entry.purchase_order_number,
          }
        : { status: 409, json: { title: 'Drafts have no document' } };
    if (method === 'GET') return { status: 200, json: view(entry) };
    if (body?.expected_revision !== entry.revision)
      return {
        status: 409,
        json: { type: 'about:blank', title: 'Conflict', status: 409 },
      };
    if (
      method === 'POST' &&
      path ===
        `${root}/order-purchase-orders/${entry.purchase_order_id}/supplier-confirmation` &&
      open(entry)
    ) {
      if (body.amendments) {
        const change = body.amendments[0];
        if (
          entry.purchase_order_id !== id(802) ||
          body.amendments.length !== 1 ||
          change?.line_id !== entry.lines[0].line_id ||
          change.quantity?.value !== '12' ||
          change.unit_price?.amount !== '95'
        )
          return { status: 422, json: { title: 'Unknown amendment' } };
        entry.total = eur('1140.00');
        Object.assign(entry.lines[0], {
          quantity: ea(12),
          unit_price: { ...eur('95'), per: ea(1) },
          net: entry.total,
        });
      }
      entry.revision++;
      entry.confirmation = {
        delivery_date: body.delivery_date,
        supplier_reference: body.supplier_reference ?? null,
        lines: body.lines ?? [],
        confirmed_at: new Date().toISOString(),
        ...by('confirmed_by'),
      };
      return { status: 200, json: view(entry) };
    }
    if (path.endsWith('/issue') && entry.state === 'draft') {
      sequence += 1;
      Object.assign(entry, {
        state: 'issued',
        revision: entry.revision + 1,
        purchase_order_number: `PO-${String(sequence).padStart(8, '0')}`,
        expected_date: addDays(lead),
        issued_at: `${today}T10:00:00Z`,
        ...by('issued_by'),
      });
      return { status: 200, json: view(entry) };
    }
    if (path.endsWith('/cancellation') && entry.state !== 'cancelled') {
      Object.assign(entry, {
        state: 'cancelled',
        revision: entry.revision + 1,
        cancellation: {
          reason: String(body?.reason ?? ''),
          cancelled_at: `${today}T11:00:00Z`,
          ...by('cancelled_by'),
        },
      });
      return { status: 200, json: view(entry) };
    }
    return {
      status: 409,
      json: { type: 'about:blank', title: 'Conflict', status: 409 },
    };
  };
}
