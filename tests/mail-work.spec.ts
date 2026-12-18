import { expect, test, type Page, type Route } from '@playwright/test';
import { createMailScenario, mailPermission } from '../scripts/mock/mail.mjs';
import {
  prepareAnswer,
  prepareFromMail,
  prepareQuestion,
} from '../scripts/mock/mail-prepare.mjs';
import {
  createSupplierInvoiceScenario,
  supplierInvoicePermission,
  supplierInvoicePermissions,
} from '../scripts/mock/supplier-invoices.mjs';
import { openFixtureWorkspace, scope } from './walkthrough/fixture';

// Mail as work in the process steps (erp4us#820): the "new by mail" block
// of a list, the conversation at a record, Today and the inbox filter.
// Runs on the stock mock scenarios. Synthetic data only.
const query = `tenant=${scope.tenant_id}&organization=${scope.organization_id}`;
const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const visit = (page: Page, path: string) =>
  page.evaluate((target) => {
    history.pushState(null, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);

async function openMailWorkspace(page: Page, baseURL: string | undefined) {
  const today = new Date().toISOString().slice(0, 10);
  const mail = createMailScenario(today);
  const invoices = createSupplierInvoiceScenario(
    today,
    { id: id(11), code: 'VECTOR', name: 'VectorDrive Components GmbH' },
    { name: 'End plate', sku: 'NM-ENDPLATE' },
    { actor_id: id(901), display_name: 'Sam Example' },
  );
  const writes: { method: string; path: string; body: unknown }[] = [];
  const respond = (route: Route, url: URL) => {
    const request = route.request();
    const method = request.method();
    const path = url.pathname;
    const body = method === 'GET' ? undefined : request.postDataJSON();
    if (mailPermission(method, path)) {
      if (method !== 'GET') writes.push({ method, path, body });
      const result = mail(method, path, url.searchParams, body);
      if (result.file)
        return route.fulfill({
          contentType: result.file.type,
          body: result.file.body,
        });
      return route.fulfill({ status: result.status, json: result.json });
    }
    // The partner's stored contact is not part of this walkthrough.
    if (method === 'GET' && path.startsWith('/v1/partners/'))
      return route.fulfill({ status: 404 });
    if (method === 'POST' && path === '/v1/partners:search') {
      const role = (body as { role: string }).role;
      return route.fulfill({
        json: {
          truncated: false,
          matches:
            role === 'supplier'
              ? [
                  {
                    id: id(11),
                    code: 'VECTOR',
                    name: 'VectorDrive Components GmbH',
                    roles: ['supplier'],
                  },
                ]
              : [],
        },
      });
    }
    if (supplierInvoicePermission(method, path)) {
      const result = invoices.handle(method, path, url.searchParams, body);
      return route.fulfill({ status: result.status, json: result.json });
    }
    return undefined;
  };
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    [
      'documents.mail.read',
      'documents.mail.process',
      'documents.mail.send',
      'master-data.partner.read',
      ...supplierInvoicePermissions,
    ],
    respond,
  );
  return { unexpected, writes };
}

test('fixture: invoice mail is worked on in its step and answered in the thread', async ({
  page,
  baseURL,
}) => {
  const { unexpected, writes } = await openMailWorkspace(page, baseURL);
  const main = page.getByRole('main');

  // Today names the new mail per role, the high priority one highlighted.
  await expect(main).toContainText(/New mails? for purchasing/);
  await expect(main).toContainText('1 high priority');

  await visit(page, `/purchasing/supplier-invoices?${query}`);
  const block = main.getByRole('region', { name: /New by mail/ }).first();
  const reminder = block.getByRole('row', {
    name: /Zahlungserinnerung Rechnung KI-2026-0417/,
  });
  await expect(reminder).toContainText('High');
  await expect(reminder).toContainText('not assigned');
  await reminder.getByRole('button', { name: /^Done/ }).click();
  await expect(block).toContainText('Marked as done.');
  await expect(reminder).toHaveCount(0);

  // The conversation at the supplier invoice: delete is refused because a
  // record was created from this mail; it can only be marked done.
  await visit(page, `/purchasing/supplier-invoices/${id(9102)}?${query}`);
  const section = main.getByRole('region', { name: 'Mail' });
  await expect(section).toContainText('from its e-invoice');
  await expect(section).toContainText('please find attached our invoice');
  await section.getByRole('button', { name: /more/i }).first().click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const removal = page.getByRole('dialog', { name: 'Delete mail?' });
  await expect(removal).toContainText('moved to the trash folder');
  await expect(removal).toContainText('can only be marked as done');
  await removal.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(section).toContainText('Marked as done.');

  // A reply goes out in the thread, from the mailbox it came in on.
  await section.getByRole('button', { name: 'Reply' }).first().click();
  const reply = page.getByRole('dialog', { name: /Reply to/ });
  await expect(reply.getByLabel('Recipient')).toHaveValue(
    'rechnung@vectordrive.example',
  );
  await expect(reply.getByLabel('Subject')).toHaveValue(
    'Re: Invoice VD-RE-24877',
  );
  await reply.getByLabel('Text').fill('Thank you, the invoice is in review.');
  await reply.getByRole('button', { name: 'Send reply' }).click();
  await expect(section).toContainText(
    'Reply sent to rechnung@vectordrive.example.',
  );
  await expect(section).toContainText('Thank you, the invoice is in review.');
  const sent = writes.find((entry) => entry.path.endsWith('/mail/outbound'));
  expect(sent?.body).toMatchObject({
    reply_to: id(7002),
    to: ['rechnung@vectordrive.example'],
  });
  expect(unexpected).toEqual([]);
});

test('fixture: unassigned mail is filtered in the inbox and assigned from the list', async ({
  page,
  baseURL,
}) => {
  const { unexpected, writes } = await openMailWorkspace(page, baseURL);
  const main = page.getByRole('main');
  await visit(page, `/documents/mail?${query}&view=unassigned`);
  await expect(main).toContainText('Preisanfrage Verpackungsmaschine');
  await expect(main).not.toContainText('Invoice VD-RE-24877');
  await visit(page, `/documents/mail?${query}`);
  await expect(main).toContainText('Invoice VD-RE-24877');
  await expect(main).toContainText('Supplier invoice VD-RE-24877');
  await expect(main).toContainText('in the mailbox trash');

  await visit(page, `/purchasing/supplier-invoices?${query}`);
  const block = main.getByRole('region', { name: /New by mail/ }).first();
  await block
    .getByRole('row', { name: /Invoice VD-RE-24903/ })
    .getByRole('button', { name: 'Assign' })
    .click();
  const assign = page.getByRole('dialog', { name: 'Assign mail' });
  await assign.getByLabel('Partner').fill('Vector');
  await assign.getByRole('button', { name: 'Find' }).nth(1).click();
  await assign.getByRole('listitem').getByRole('button').first().click();
  await expect(block).toContainText('Assigned to');
  expect(writes.at(-1)?.path).toBe(`/v1/documents/mail/${id(7003)}/assign`);
  expect(unexpected).toEqual([]);
});

test('fixture: a customer request is prepared by the assistant from the new-mail list', async ({
  page,
  baseURL,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const mail = createMailScenario(today);
  const asked: string[] = [];
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    [
      'documents.mail.read',
      'documents.mail.process',
      'sales.quotation.read',
      'sales.quotation.draft.write',
    ],
    (route, url) => {
      const request = route.request();
      const method = request.method();
      const path = url.pathname;
      const body = method === 'GET' ? undefined : request.postDataJSON();
      if (mailPermission(method, path)) {
        const result = mail(method, path, url.searchParams, body);
        return route.fulfill({ status: result.status, json: result.json });
      }
      if (method === 'GET' && path === '/v1/sales/quotations')
        return route.fulfill({ json: { items: [], next_after: null } });
      if (method === 'POST' && path === '/v1/workspace/goals') {
        const text = (body as { text: string }).text;
        asked.push(text);
        const question = prepareQuestion(text);
        const read = question
          ? mail('GET', `/v1/documents/mail/${question.id}`, url.searchParams)
          : null;
        const prepared = prepareFromMail(read?.json, false);
        return route.fulfill({
          json: prepareAnswer(prepared, () => true).body,
        });
      }
      return undefined;
    },
    [],
    { settings: { workspaceAssistant: true } },
  );
  // The ingress marks the assistant route; the question itself is owned.
  await page.route('**/v1/workspace/goals', (route) =>
    route.request().method() === 'HEAD'
      ? route.fulfill({
          status: 204,
          headers: { 'X-Erp4us-Workspace-Assistant-Contract': 'assistant-v1' },
        })
      : route.fallback(),
  );
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations?${query}`);
  const block = main.getByRole('region', { name: /New by mail/ }).first();
  const request = block.getByRole('row', { name: /Antriebsmotoren/ });
  await expect(request).toContainText('Atlas bittet um ein Angebot');
  await request
    .getByRole('button', { name: /^Prepare: Anfrage: 20 Antriebsmotoren/ })
    .click();

  // The assistant opens with the quotation draft to confirm.
  const proposal = page.getByRole('dialog');
  await expect(proposal).toContainText(
    'Create a draft quotation for Atlas Handling Technologies GmbH (ATLAS) from the mail: 20 EA NM-MOTOR-48',
  );
  await expect(
    proposal.getByRole('button', { name: /Confirm/ }).first(),
  ).toBeVisible();
  // The conversation shows the mail's subject; the owner gets its id.
  await expect(proposal).toContainText(
    'Prepare: Anfrage: 20 Antriebsmotoren NM-MOTOR-48',
  );
  await expect(proposal).not.toContainText(id(7203));
  await expect(proposal).toContainText('Total: EUR 5,380.00');
  expect(asked).toEqual([`prepare mail ${id(7203)}`]);
  expect(unexpected).toEqual([]);
});
