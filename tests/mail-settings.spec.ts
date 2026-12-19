import { expect, test, type Page } from '@playwright/test';
import { createMailScenario, mailPermission } from '../scripts/mock/mail.mjs';
import { openFixtureWorkspace } from './walkthrough/fixture';

// Administration → Mail (erp4us#820): the company's mailboxes with their
// purposes, the connection test and the mailbox dialog. Synthetic data only.
const visit = (page: Page, path: string) =>
  page.evaluate((target) => {
    history.pushState(null, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);

test('fixture: an administrator tests, switches off and adds mailboxes', async ({
  page,
  baseURL,
}) => {
  const mail = createMailScenario(new Date().toISOString().slice(0, 10));
  const saved: unknown[] = [];
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    [
      'documents.mail.read',
      'documents.mail.configure',
      'documents.mailbox.manage',
    ],
    (route, url) => {
      const method = route.request().method();
      if (!mailPermission(method, url.pathname)) return undefined;
      const body =
        method === 'GET' ? undefined : route.request().postDataJSON();
      if (method === 'POST' && url.pathname === '/v1/documents/mailboxes')
        saved.push(body);
      const result = mail(method, url.pathname, url.searchParams, body);
      return route.fulfill({ status: result.status, json: result.json });
    },
  );
  await visit(page, '/administration/mail');
  const main = page.getByRole('main');
  const list = main.getByRole('table', { name: 'Mailboxes' });
  const sales = list.getByRole('row', { name: /vertrieb@novamotion\.example/ });
  const buying = list.getByRole('row', { name: /einkauf@novamotion\.example/ });
  await expect(sales).toContainText('Sales');
  await expect(sales).toContainText('General');
  await expect(buying).toContainText('Incoming invoices');
  await expect(buying).toContainText('did not answer');
  await expect(main).toContainText(
    'their mail goes through the general mailbox: Service.',
  );
  await expect(main).not.toContainText('password');
  // A failing mailbox is a persistent page problem: a spartan alert on top.
  await expect(
    main.getByRole('alert').filter({ hasText: 'Mail is not being fetched' }),
  ).toContainText('The last check of Einkauf failed.');

  await buying
    .getByRole('button', { name: 'Test connection: Einkauf' })
    .click();
  await expect(main).toContainText(/Einkauf – receiving: does not work/);
  await sales.getByRole('button', { name: 'Switch off: Vertrieb' }).click();
  await expect(sales).toContainText('Off');

  await main.getByRole('button', { name: 'Add mailbox' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add mailbox' });
  await dialog.getByLabel('Name').fill('Service');
  await dialog.getByRole('checkbox', { name: 'Service' }).click();
  const inbox = dialog.getByRole('group', { name: 'Receiving (IMAP)' });
  const outbox = dialog.getByRole('group', { name: 'Sending (SMTP)' });
  await inbox.getByLabel('Server').fill('imap.example.com');
  await inbox.getByLabel('User').fill('service@novamotion.example');
  await inbox.getByLabel('Password').fill('wrong');
  await outbox.getByLabel('Server').fill('smtp.example.com');
  await outbox.getByLabel('User').fill('service@novamotion.example');
  await outbox.getByLabel('Password').fill('synthetic-secret');
  await outbox.getByLabel('Sender address').fill('service@novamotion.example');
  await dialog.getByRole('button', { name: 'Save mailbox' }).click();
  await expect(dialog).toContainText('Not saved: Receiving (IMAP)');
  await inbox.getByLabel('Password').fill('synthetic-secret');
  await dialog.getByRole('button', { name: 'Save mailbox' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page
      .locator('[data-sonner-toast]')
      .filter({ hasText: 'The mailbox was saved.' }),
  ).toBeVisible();
  await expect(
    list.getByRole('row', { name: /service@novamotion\.example/ }),
  ).toContainText('Service');
  expect(saved).toHaveLength(2);
  expect(saved[1]).toMatchObject({ name: 'Service', purposes: ['service'] });
  expect(unexpected).toEqual([]);
});

test('fixture: mailboxes from the mail file are shown, not edited', async ({
  page,
  baseURL,
}) => {
  const endpoint = {
    host: 'imap.example.com',
    port: 993,
    tls: 'tls',
    user: 'office@example.com',
    password_set: true,
  };
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['documents.mail.read', 'documents.mail.configure'],
    (route, url) => {
      if (url.pathname === '/v1/documents/mailbox')
        return route.fulfill({
          json: { configured: true, mailboxes: [], fallback_purposes: [] },
        });
      if (url.pathname === '/v1/documents/mailboxes')
        return route.fulfill({
          json: {
            source: 'file',
            editable: false,
            fallback_purposes: [],
            items: [
              {
                id: 'default',
                name: null,
                purposes: ['general'],
                enabled: true,
                imap: { ...endpoint, folder: 'INBOX' },
                smtp: {
                  ...endpoint,
                  host: 'smtp.example.com',
                  from: 'office@example.com',
                },
              },
            ],
          },
        });
      return undefined;
    },
  );
  await visit(page, '/administration/mail');
  const main = page.getByRole('main');
  await expect(main).toContainText('come from the mail file on the server');
  await expect(main).toContainText('office@example.com');
  await expect(main.getByRole('button', { name: 'Add mailbox' })).toHaveCount(
    0,
  );
  await expect(main.getByRole('button', { name: /^Edit/ })).toHaveCount(0);
  await expect(main.getByRole('button', { name: /^Delete/ })).toHaveCount(0);
  expect(unexpected).toEqual([]);
});

test('fixture: a failed action shows an error toast whose details open the notification popup', async ({
  page,
  baseURL,
}) => {
  const mail = createMailScenario(new Date().toISOString().slice(0, 10));
  await openFixtureWorkspace(
    page,
    baseURL,
    [
      'documents.mail.read',
      'documents.mail.configure',
      'documents.mailbox.manage',
    ],
    (route, url) => {
      const method = route.request().method();
      if (!mailPermission(method, url.pathname)) return undefined;
      if (url.pathname.endsWith('/disable'))
        return route.fulfill({ status: 503 });
      const body =
        method === 'GET' ? undefined : route.request().postDataJSON();
      const result = mail(method, url.pathname, url.searchParams, body);
      return route.fulfill({ status: result.status, json: result.json });
    },
  );
  await visit(page, '/administration/mail');
  const main = page.getByRole('main');
  await main
    .getByRole('row', { name: /vertrieb@novamotion\.example/ })
    .getByRole('button', { name: 'Switch off: Vertrieb' })
    .click();
  const toast = page.locator('[data-sonner-toast][data-type="error"]');
  await expect(toast).toContainText('That did not work. Try again.');
  await toast.getByRole('button', { name: 'Details' }).click();
  const popup = page.getByRole('dialog', { name: 'Notifications' });
  const todo = popup.getByRole('region', { name: 'To do · 1' });
  await expect(todo).toContainText('That did not work. Try again.');
  await expect(
    todo.getByRole('button', { name: 'Mark as done' }),
  ).toBeFocused();
  await todo.getByRole('button', { name: 'Mark as done' }).click();
  await expect(popup.getByRole('region', { name: 'Done · 1' })).toContainText(
    'That did not work. Try again.',
  );
  await page.keyboard.press('Escape');
  await expect(popup).toBeHidden();
});
