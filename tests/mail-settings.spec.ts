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
