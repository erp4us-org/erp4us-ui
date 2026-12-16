import { expect, test, type Page } from '@playwright/test';
import { openFixtureWorkspace } from './walkthrough/fixture';

// Administration → Mail (erp4us#727): mailbox status and the connection
// test. Synthetic data only.
const visit = (page: Page, path: string) =>
  page.evaluate((target) => {
    history.pushState(null, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);

test('fixture: the mailbox status and an explicit connection test', async ({
  page,
  baseURL,
}) => {
  let tests = 0;
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['documents.mail.read', 'documents.mailbox.manage'],
    (route, url) => {
      if (url.pathname === '/v1/documents/mailbox')
        return route.fulfill({
          json: {
            configured: true,
            imap: {
              host: 'imap.example.com',
              port: 993,
              tls: 'tls',
              user: 'office@example.com',
            },
            smtp: {
              host: 'smtp.example.com',
              port: 587,
              tls: 'starttls',
              user: 'office@example.com',
              from: 'office@example.com',
            },
            last_poll_at: '2026-12-16T08:00:00Z',
            last_success_at: '2026-12-16T07:00:00Z',
            last_error: 'The inbox did not answer in time.',
          },
        });
      if (url.pathname === '/v1/documents/mailbox/test') {
        tests += 1;
        return route.fulfill({
          json: {
            imap: { ok: true, error: null },
            smtp: { ok: false, error: 'The server refused the password.' },
          },
        });
      }
      return undefined;
    },
  );
  await visit(page, '/administration/mail');
  const main = page.getByRole('main');
  const inbox = main.getByRole('region', { name: 'Inbox (IMAP)' });
  await expect(inbox).toContainText('imap.example.com:993');
  await expect(inbox).toContainText('INBOX');
  await expect(main).toContainText('The inbox did not answer in time.');
  expect(tests).toBe(0);
  await main.getByRole('button', { name: 'Test connection' }).click();
  await expect(inbox).toContainText('Works');
  const sending = main.getByRole('region', { name: /Sending \(SMTP\)/ });
  await expect(sending).toContainText('Does not work');
  await expect(sending).toContainText('The server refused the password.');
  expect(tests).toBe(1);
  expect(unexpected).toEqual([]);
});

const endpoint = {
  host: 'imap.example.com',
  port: 993,
  tls: 'tls',
  user: 'office@example.com',
  password_set: true,
};
const status = {
  configured: true,
  imap: null,
  smtp: null,
  last_poll_at: null,
  last_success_at: null,
  last_error: null,
};

test('fixture: an administrator saves and tests the mailbox settings', async ({
  page,
  baseURL,
}) => {
  const saved: unknown[] = [];
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['documents.mail.read', 'documents.mail.configure'],
    (route, url) => {
      if (url.pathname === '/v1/documents/mailbox')
        return route.fulfill({ json: status });
      if (url.pathname !== '/v1/documents/mailbox/settings') return undefined;
      const settings = {
        source: 'panel',
        editable: true,
        imap: { ...endpoint, folder: 'INBOX' },
        smtp: {
          ...endpoint,
          host: 'smtp.example.com',
          port: 587,
          tls: 'starttls',
          from: 'office@example.com',
        },
        updated_at: '2026-12-16T08:00:00Z',
      };
      if (route.request().method() === 'GET')
        return route.fulfill({ json: settings });
      saved.push(route.request().postDataJSON());
      return saved.length === 1
        ? route.fulfill({
            status: 422,
            contentType: 'application/problem+json',
            body: JSON.stringify({
              type: 'about:blank',
              title: 'Unprocessable Entity',
              status: 422,
              detail: 'The settings were not saved.',
              imap: {
                ok: false,
                error: 'The server rejected the user name or password',
              },
              smtp: { ok: true, error: null },
            }),
          })
        : route.fulfill({ json: settings });
    },
  );
  await visit(page, '/administration/mail');
  const main = page.getByRole('main');
  const inbox = main.getByRole('group', { name: 'Inbox (IMAP)' });
  await expect(inbox.getByLabel('Server')).toHaveValue('imap.example.com');
  await expect(inbox).toContainText('Set');
  await inbox.getByRole('button', { name: 'Change password' }).click();
  await expect(inbox.getByLabel('Password')).toHaveValue('');
  await inbox.getByLabel('Password').fill('synthetic-new');
  await main.getByRole('button', { name: 'Save and test' }).click();
  await expect(inbox).toContainText(
    'The server rejected the user name or password',
  );
  await expect(
    main.getByRole('group', { name: 'Sending (SMTP)' }),
  ).toContainText('Works');
  await main.getByRole('button', { name: 'Save and test' }).click();
  await expect(main).toContainText('Saved. Both connections work.');
  const body = saved[0] as {
    imap: Record<string, unknown>;
    smtp: Record<string, unknown>;
  };
  expect(body.imap['password']).toBe('synthetic-new');
  expect('password' in body.smtp).toBe(false);
  expect(saved).toHaveLength(2);
  expect(unexpected).toEqual([]);
});

test('fixture: a mailbox from the mail file is shown, not edited', async ({
  page,
  baseURL,
}) => {
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['documents.mail.configure'],
    (route, url) =>
      url.pathname === '/v1/documents/mailbox/settings'
        ? route.fulfill({
            json: {
              source: 'file',
              editable: false,
              imap: { ...endpoint, folder: 'INBOX' },
              smtp: {
                ...endpoint,
                host: 'smtp.example.com',
                from: 'office@example.com',
              },
              updated_at: null,
            },
          })
        : undefined,
  );
  await visit(page, '/administration/mail');
  const main = page.getByRole('main');
  await expect(main).toContainText('Set on the server (mail file)');
  await expect(main).toContainText('smtp.example.com:993');
  await expect(main.getByRole('button', { name: 'Save and test' })).toHaveCount(
    0,
  );
  await expect(main.getByRole('textbox')).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
