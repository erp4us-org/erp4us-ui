import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openFixtureWorkspace, scope } from './walkthrough/fixture';

// Supplier invoice verification (erp4us#813) and inbound mail (erp4us#812).
// Check, approve or dispute, mark paid: nothing is posted. Synthetic data.
const query = `tenant=${scope.tenant_id}&organization=${scope.organization_id}`;
const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const actor = { actor_id: id(901), actor_name: 'Sam Example' };
const order = {
  purchase_order_id: id(801),
  purchase_order_number: 'PO-00000801',
  supplier: { id: id(11), code: 'SUP', name: 'Example Components GmbH' },
};
const invoice = (
  seq: number,
  number: string,
  price: string,
  deviations: { code: string; message: string; line?: string }[],
) => ({
  id: id(seq),
  revision: 1,
  status: deviations.length ? 'exception' : 'matched',
  overdue: false,
  source: { kind: 'mail', mail_id: id(7002), attachment_index: 0 },
  file: {
    file_name: `${number}.xml`,
    media_type: 'application/xml',
    size_bytes: 9000,
    sha256: 'a'.repeat(64),
  },
  invoice: {
    syntax: 'cii',
    kind: 'invoice',
    number,
    type_code: '380',
    issue_date: '2026-12-17',
    due_date: '2027-01-16',
    currency: 'EUR',
    order_reference: 'PO-00000801',
    seller: { name: 'Example Components GmbH', vat_id: 'DE000000001' },
    lines: [
      {
        id: '1',
        name: 'End plate',
        buyer_item_id: 'NM-PLATE',
        quantity: '10',
        unit: 'H87',
        unit_price: price,
        price_basis: '1',
        net: (Number(price) * 10).toFixed(2),
        vat_percent: '19',
      },
    ],
    vat: [{ category: 'S', percent: '19', basis: '190.00', amount: '36.10' }],
    totals: {
      lines: '190.00',
      net: '190.00',
      vat: '36.10',
      gross: '226.10',
      due: '226.10',
    },
  },
  check: {
    state: deviations.length ? 'exception' : 'matched',
    purchase_order: order,
    lines: [
      {
        line: '1',
        sku: 'NM-PLATE',
        quantity: '10',
        ordered: 10,
        received: 10,
        ordered_price: '18.50',
      },
    ],
    deviations,
  },
  received: { at: '2026-12-18T07:55:00Z', ...actor },
  decision: null,
  payment: null,
});
const priceDeviation = {
  code: 'price',
  message: 'Price for NM-PLATE 19.00 instead of 18.50 as ordered',
  line: '1',
};

async function serve(
  page: Page,
  baseURL: string | undefined,
  grants: string[],
) {
  const invoices = [
    invoice(9102, 'SUP-2', '19.00', [priceDeviation]),
    // Matched when received; Procurement's second check finds the price.
    invoice(9101, 'SUP-1', '19.00', []),
  ];
  const posted: { path: string; body: unknown }[] = [];
  const mail = {
    id: id(7002),
    direction: 'inbound',
    state: 'received',
    message_id: '<m1@example.test>',
    from: 'billing@supplier.example',
    to: ['purchasing@company.example'],
    subject: 'Invoice SUP-3',
    attachments: [
      {
        file_name: 'SUP-3.xml',
        media_type: 'application/xml',
        size_bytes: 9000,
        document_id: null,
        version: null,
        status: 'accepted',
        kind: 'e_invoice',
      },
      {
        file_name: 'drawings.zip',
        media_type: 'application/zip',
        size_bytes: 120000,
        document_id: null,
        version: null,
        status: 'skipped',
        reason: 'archives are not processed',
      },
    ],
    about: null,
    command_id: null,
    size_bytes: 140000,
    attempts: 0,
    error: null,
    created_at: '2026-12-18T07:55:00Z',
    sent_at: null,
    text: 'Hello,\n<b>please</b> find our invoice attached.',
  };
  const tooLarge = {
    ...mail,
    id: id(7005),
    state: 'skipped',
    subject: 'Scanned catalogue',
    attachments: [],
    reason: 'the mail is larger than the 25 MB limit',
  };
  const problem = (status: number, detail: string) => ({
    status,
    contentType: 'application/problem+json',
    body: JSON.stringify({ type: 'about:blank', title: 'x', status, detail }),
  });
  await openFixtureWorkspace(page, baseURL, grants, (route, url) => {
    const method = route.request().method();
    const path = url.pathname;
    const root = '/v1/procurement/supplier-invoices';
    if (method === 'POST') {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      posted.push({ path, body });
      if (path === `${root}/from-mail`)
        return route.fulfill(
          problem(
            409,
            `Invoice SUP-1 from Example Components GmbH was already received as supplier invoice ${id(9101)}`,
          ),
        );
      const target = invoices.find(
        (entry) => path === `${root}/${entry.id}/approval`,
      );
      if (!target) return route.fulfill({ status: 404 });
      if (!body['accept_deviations'])
        return route.fulfill(
          problem(
            409,
            `The invoice has deviations; approve with accept_deviations to accept them: ${priceDeviation.message}`,
          ),
        );
      Object.assign(target, {
        revision: 2,
        status: 'approved',
        decision: {
          at: '2026-12-18T09:00:00Z',
          ...actor,
          status: 'approved',
          reason: body['reason'],
          accepted_deviations: [priceDeviation.message],
        },
      });
      return route.fulfill({ json: target });
    }
    if (method !== 'GET') return undefined;
    if (path === `${root}/attention-today`)
      return route.fulfill({
        json: { to_check: 2, exceptions: 1, overdue: 0 },
      });
    if (path === root)
      return route.fulfill({ json: { items: invoices, next_cursor: null } });
    const found = invoices.find((entry) => path === `${root}/${entry.id}`);
    if (found) return route.fulfill({ json: found });
    if (path === '/v1/documents/mail')
      return route.fulfill({
        json: {
          items: [mail, tooLarge].map(({ text: _text, ...rest }) => rest),
        },
      });
    if (path === `/v1/documents/mail/${mail.id}`)
      return route.fulfill({ json: mail });
    return undefined;
  });
  return { posted };
}

test('fixture: Today opens supplier invoices to check and a deviation is approved with a reason', async ({
  page,
  baseURL,
}) => {
  const { posted } = await serve(page, baseURL, [
    'procurement.supplier-invoice.read',
    'procurement.supplier-invoice.approve',
  ]);
  const main = page.getByRole('main');
  await main
    .getByRole('region', { name: 'Today' })
    .getByRole('link', { name: /2\s*Supplier invoices to check/ })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/purchasing/supplier-invoices\\?${query}&view=to-check$`),
  );
  const table = main.getByRole('table', { name: 'Supplier invoices' });
  await expect(table.getByRole('row', { name: /SUP-2/ })).toContainText(
    'Deviations',
  );
  await table.getByRole('link', { name: 'SUP-2' }).click();
  await expect(main).toContainText(
    'Line 1: Price for NM-PLATE 19.00 instead of 18.50 as ordered',
  );
  await expect(
    main.getByRole('table', { name: 'Invoice lines' }),
  ).toContainText('Price differs');

  await main.getByRole('button', { name: 'Approve', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Approve only if you accept them.');
  await dialog
    .getByRole('button', { name: 'Approve with accepted deviations' })
    .click();
  await expect(dialog).toContainText('Say why the deviations are accepted.');
  expect(posted).toHaveLength(0);
  await dialog
    .getByLabel('Why are the deviations accepted?')
    .fill('Agreed by phone');
  await dialog
    .getByRole('button', { name: 'Approve with accepted deviations' })
    .click();
  await expect(dialog).toBeHidden();
  await expect(main).toContainText('Approved for payment.');
  await expect(main).toContainText('Agreed by phone');
  expect(posted).toEqual([
    {
      path: `/v1/procurement/supplier-invoices/${id(9102)}/approval`,
      body: {
        expected_revision: 1,
        accept_deviations: true,
        reason: 'Agreed by phone',
      },
    },
  ]);
  expect(
    (await new AxeBuilder({ page }).include('main').analyze()).violations,
  ).toEqual([]);
});

test('fixture: a refused approval lists the deviations, and inbound mail shows skipped attachments', async ({
  page,
  baseURL,
}) => {
  const { posted } = await serve(page, baseURL, [
    'procurement.supplier-invoice.read',
    'procurement.supplier-invoice.receive',
    'procurement.supplier-invoice.approve',
    'documents.mail.read',
  ]);
  const main = page.getByRole('main');
  await page.evaluate(
    (target) => {
      history.pushState(null, '', target);
      dispatchEvent(new PopStateEvent('popstate'));
    },
    `/purchasing/supplier-invoices/${id(9101)}?${query}`,
  );
  await expect(main).toContainText('Matches the purchase order');
  await main.getByRole('button', { name: 'Approve', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Approve for payment' }).click();
  await expect(dialog).toContainText(priceDeviation.message);
  await expect(
    dialog.getByRole('button', { name: 'Approve with accepted deviations' }),
  ).toBeVisible();
  expect(posted).toHaveLength(1);
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  await page.evaluate((target) => {
    history.pushState(null, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, `/documents/mail?${query}`);
  const list = main.getByRole('table', { name: 'Inbound mail' });
  await expect(list).toContainText(
    'Attachment drawings.zip skipped: archives are not processed',
  );
  await expect(
    list.getByRole('row', { name: /Scanned catalogue/ }),
  ).toContainText('The mail is larger than the 25 MB limit');
  await list.getByRole('link', { name: 'Invoice SUP-3' }).click();
  // The sender's text stays text.
  await expect(main.locator('pre')).toHaveText(
    'Hello,\n<b>please</b> find our invoice attached.',
  );
  await main.getByRole('button', { name: 'Check as supplier invoice' }).click();
  await expect(main).toContainText('This invoice was already received.');
  await main.getByRole('link', { name: 'Open the earlier invoice' }).click();
  await expect(page).toHaveURL(
    new RegExp(`/purchasing/supplier-invoices/${id(9101)}\\?`),
  );
  expect(posted.at(-1)).toEqual({
    path: '/v1/procurement/supplier-invoices/from-mail',
    body: { mail_id: id(7002), attachment_index: 0 },
  });
});
