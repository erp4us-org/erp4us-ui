// "Prepare" on a received mail (erp4us#827/#828) in the NovaMotion
// simulation: by the mail's analysis, a quotation draft from a customer's
// request, the supplier's dates on the purchase order it answers, or a
// warning instead of a second order. Synthetic only.
import { randomUUID } from 'node:crypto';
import { articles, customer, purchaseOrder, supplier } from './novamotion.mjs';

const question =
  /^(?:prepare mail ([0-9a-f-]{36})|bereite e-mail ([0-9a-f-]{36}) vor|e-mail ([0-9a-f-]{36}) vorbereiten)[.!]?$/i;

/** The mail id and language of "prepare mail <id>", or null. */
export function prepareQuestion(text) {
  const match = question.exec(text.trim());
  if (!match) return null;
  return {
    id: (match[1] ?? match[2] ?? match[3]).toLowerCase(),
    german: !match[1],
  };
}

const money = (amount) => ({ amount, currency: 'EUR' });
// The price of the break that applies to this quantity.
function salesPrice(article, quantity) {
  const facts = article.commercial;
  let price = facts.sales_price.amount;
  for (const step of facts.sales_price_breaks ?? [])
    if (quantity >= Number(step.from.value)) price = step.price.amount;
  return price;
}

/**
 * The assistant's answer for one mail: `{ answer, proposal?, confirm? }`.
 * `confirm(scenario)` performs the confirmed proposal and returns the
 * owner's result.
 */
export function prepareFromMail(mail, german) {
  const say = (en, de) => ({ answer: german ? de : en });
  if (!mail || mail.direction !== 'inbound' || mail.state !== 'received')
    return say(
      'There is no received mail with that id that you may see.',
      'Es gibt keine empfangene E-Mail mit dieser Kennung, die Sie sehen dürfen.',
    );
  if (['done', 'deleted'].includes(mail.work?.state))
    return say(
      'This mail is already done; nothing is prepared.',
      'Diese E-Mail ist bereits erledigt; es wird nichts vorbereitet.',
    );
  const refs = mail.references ?? [];
  const mailRef = { id: mail.id };
  const id = randomUUID();
  const base = {
    id,
    status: 'pending',
    expires_at: new Date(Date.now() + 900_000).toISOString(),
    confirm: `/v1/workspace/proposals/${id}/confirmation`,
  };
  switch (mail.analysis?.type) {
    case 'customer_request': {
      const partner = refs.find((ref) => ref.kind === 'partner');
      if (partner?.id !== customer.id)
        return say(
          'The sender is not tied to a customer. Assign the mail to the customer or create the partner first.',
          'Der Absender ist keinem Kunden zugeordnet. Bitte die E-Mail zuerst dem Kunden zuordnen oder den Partner anlegen.',
        );
      const lines = (mail.analysis.lines ?? [])
        .map(({ quantity, article }) => ({
          quantity,
          article: articles.find(
            (row) => row.sku === article && row.commercial?.sales_price,
          ),
        }))
        .filter((line) => line.article);
      if (!lines.length)
        return say(
          'The mail names no article from the catalog; nothing is prepared.',
          'Die E-Mail nennt keinen Artikel aus dem Katalog; es wird nichts vorbereitet.',
        );
      const rows = lines.map(({ quantity, article }) => {
        const price = Number(salesPrice(article, quantity)).toFixed(2);
        return {
          sku: article.sku,
          name: article.name,
          quantity: { value: String(quantity), unit: 'EA' },
          unit_price: money(price),
          net: money((Number(price) * quantity).toFixed(2)),
        };
      });
      const total = rows
        .reduce((sum, row) => sum + Number(row.net.amount), 0)
        .toFixed(2);
      const listed = rows
        .map(
          (row) =>
            `${row.quantity.value} EA ${row.sku} ${row.name} ${german ? 'zu' : 'at'} EUR ${row.unit_price.amount} = EUR ${row.net.amount}`,
        )
        .join(', ');
      const quotationId = randomUUID();
      const body = {
        id: quotationId,
        offer: {
          customer_id: customer.id,
          lines: rows.map((row) => ({ sku: row.sku, quantity: row.quantity })),
        },
      };
      const summary = german
        ? `Angebotsentwurf für ${customer.name} (${customer.code}) aus der E-Mail: ${listed}. Summe EUR ${total} zu heutigen Katalogpreisen; Sales rechnet den Entwurf beim Speichern.`
        : `Create a draft quotation for ${customer.name} (${customer.code}) from the mail: ${listed}. Total EUR ${total} at today's catalog prices; Sales prices the draft when it saves it.`;
      return {
        answer: summary,
        proposal: {
          ...base,
          command: 'sales_quotation',
          summary,
          permission: 'sales.quotation.draft.write',
          details: {
            customer,
            lines: rows,
            total: money(total),
            mail: mailRef,
          },
          request: {
            service: 'sales',
            method: 'POST',
            path: '/v1/sales/quotations',
            body,
          },
        },
        confirm: (scenario, customers) => {
          const created = scenario.quotations(
            'POST',
            '/v1/sales/quotations',
            new URLSearchParams(),
            body,
            { empty: false, customers },
          );
          if (created.status === 201) {
            const quotation = scenario.quotations(
              'GET',
              `/v1/sales/quotations/${quotationId}`,
              new URLSearchParams(),
              undefined,
              { empty: false, customers },
            ).json;
            scenario.mail(
              'POST',
              `/v1/documents/mail/${mail.id}/assign`,
              new URLSearchParams(),
              {
                references: [
                  {
                    kind: 'sales-quotation',
                    id: quotationId,
                    number: quotation?.quotation_number,
                  },
                ],
              },
            );
            return { service: 'sales', status: 201, body: quotation };
          }
          return {
            service: 'sales',
            status: created.status,
            body: created.json,
          };
        },
      };
    }
    case 'customer_order': {
      const order = refs.find((ref) => ref.kind === 'sales-order');
      if (order)
        return say(
          `This order mail already belongs to ${order.number ?? 'an order'}; no second order is prepared.`,
          `Diese Bestell-E-Mail gehört bereits zu ${order.number ?? 'einem Auftrag'}; es wird kein zweiter Auftrag vorbereitet.`,
        );
      return say(
        'The mail does not name an accepted quotation. Assign it to the quotation first.',
        'Die E-Mail nennt kein angenommenes Angebot. Bitte zuerst dem Angebot zuordnen.',
      );
    }
    case 'supplier_confirmation': {
      const po = refs.find((ref) => ref.kind === 'order-purchase-order');
      if (po?.number !== purchaseOrder.purchase_order_number)
        return say(
          'The mail is not tied to one of our purchase orders. Assign it to the purchase order first.',
          'Die E-Mail gehört zu keiner unserer Bestellungen. Bitte zuerst der Bestellung zuordnen.',
        );
      const [line] = purchaseOrder.order.lines;
      const terms = (delivery_date) => ({
        delivery_date,
        quantity: { value: line.pieces, unit: line.unit },
        unit_price: {
          ...money(line.unit_price),
          per: { value: '1', unit: 'EA' },
        },
      });
      const summary = german
        ? `Liefertermin 08.01.2027 für ${po.number} übernehmen; Menge und Preis wie bestellt.`
        : `Record the delivery date 2027-01-08 for ${po.number}; quantity and price as ordered.`;
      return {
        answer: summary,
        proposal: {
          ...base,
          command: 'supplier_confirmation',
          summary,
          permission: 'procurement.purchase-order.confirmation.write',
          details: {
            supplier,
            purchase_order: { purchase_order_number: po.number },
            lines: [
              {
                line_id: line.purchase_line_id,
                supplier_article_number: 'VD-EP-12',
                ordered: terms('2027-01-06'),
                confirmed: terms('2027-01-08'),
              },
            ],
          },
          request: {
            service: 'procurement',
            method: 'POST',
            path: `/v1/procurement/order-purchase-orders/${po.id}/supplier-confirmation`,
            body: { delivery_date: '2027-01-08' },
          },
        },
        confirm: () => ({ service: 'procurement', status: 200, body: {} }),
      };
    }
    default:
      return say(
        'For this kind of mail there is no step to prepare. Open the mail and assign it, or mark it done.',
        'Für diese Art E-Mail gibt es keinen Schritt zum Vorbereiten. Bitte öffnen und zuordnen oder als erledigt markieren.',
      );
  }
}

/** The owner's answer to "prepare mail <id>", with the proposal only when
 * the person may confirm it. */
export function prepareAnswer(prepared, allowed) {
  const proposal =
    prepared.proposal && allowed(prepared.proposal.permission)
      ? prepared.proposal
      : null;
  return {
    proposal,
    body: {
      kind: 'assistant_answer',
      source: 'deterministic',
      grounding: 'verified',
      answer: prepared.answer,
      ...(proposal ? { proposal } : {}),
      sources: [],
      steps: [
        {
          tool: 'read_mail',
          outcome: 'found',
          evidence: '/v1/documents/mail',
          data_truncated: false,
        },
      ],
    },
  };
}
