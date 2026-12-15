// Proposed delivery dates (erp4us#714): a deterministic answer per SKU so
// every kind of reason shows. Synthetic data only.
const day = (offset) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};
const ea = (value) => ({ value: String(value), unit: 'EA' });
const supplier = {
  id: '00000000-0000-4000-8000-000000027501',
  code: 'SUP-DRIVES',
  name: 'Drives Supply GmbH',
};

function line(part) {
  const quantity = Number(part.quantity);
  const base = {
    ...(part.line_id ? { line_id: part.line_id } : {}),
    sku: part.sku,
    product_revision: part.product_revision ?? null,
    name: part.name ?? null,
    quantity: ea(quantity),
  };
  switch (part.sku) {
    case 'NM-MOTOR-24':
      return {
        ...base,
        delivery_date: null,
        unknown: 'no_lead_time',
        sources: [],
      };
    case 'NM-ENDPLATE': {
      const stock = Math.min(2, quantity);
      const sources = [{ source: 'stock', quantity: ea(stock), date: day(0) }];
      if (quantity > stock)
        sources.push({
          source: 'purchase_order',
          quantity: ea(quantity - stock),
          date: day(12),
          date_basis: 'confirmed',
          purchase_order_id: '00000000-0000-4000-8000-000000027502',
          purchase_order_number: 'PO-00000042',
        });
      return {
        ...base,
        delivery_date: sources.at(-1).date,
        unknown: null,
        sources,
      };
    }
    default:
      return {
        ...base,
        delivery_date: day(21),
        unknown: null,
        sources: [
          {
            source: 'new_purchase',
            quantity: ea(quantity),
            date: day(21),
            supplier,
            lead_time_days: 21,
          },
        ],
      };
  }
}

export function deliveryProposal(parts) {
  const lines = parts.map(line);
  const dates = lines.map(({ delivery_date: date }) => date);
  return {
    today: day(0),
    delivery_date: dates.includes(null) ? null : dates.sort().at(-1),
    lines,
  };
}

// The goods lines still to deliver of a confirmed order.
export function orderDeliveryProposal(order) {
  const shipped = order.fulfillment?.lines ?? [];
  const parts = (order.lines ?? [order.line])
    .filter(({ quantity, unit }) => (quantity?.unit ?? unit) === 'EA')
    .map((item) => {
      const open = shipped.find(({ line_id }) => line_id === item.id)?.open;
      return {
        line_id: item.id,
        sku: item.sku,
        product_revision: item.product_revision,
        name: item.name,
        quantity: open?.value ?? item.quantity?.value ?? item.pieces,
      };
    })
    .filter(({ quantity }) => quantity !== '0');
  return {
    sales_order_id: order.id,
    sales_revision: order.revision ?? null,
    blocked: false,
    ...deliveryProposal(parts),
  };
}
