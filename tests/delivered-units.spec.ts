import { expect, test } from '@playwright/test';
import { openFixtureWorkspace, scope } from './walkthrough/fixture';

// Delivered units (erp4us#753): one shipped serial number with the version
// that shipped, the parts recorded at delivery and one retrofit. Synthetic.
const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const unit = {
  instance_id: id(9001),
  serial_number: 'PS-7',
  sku: 'NM-PACKER',
  article_id: id(9100),
  version_id: id(9110),
  version: 'v1.1',
  customer_id: id(9200),
  sales_order_id: id(9300),
  shipment_id: id(9301),
  shipped_at: '2026-12-04T10:30:00Z',
};
const part = (article: number, version: number, value: string) => ({
  article_id: id(article),
  version_id: id(version),
  quantity: { value, unit: 'EA' },
});
const sensor = (value: string) => part(9101, 9111, value);
const limitSwitch = (value: string) => part(9102, 9112, value);
// A numbered bought drive with its own motor, one level deep.
const drive = {
  ...part(9103, 9113, '1'),
  serial_number: 'D-17',
  components: [{ ...part(9104, 9114, '1'), serial_number: 'M-5' }],
};
const articles: Record<string, { sku: string; name: string }> = {
  [id(9100)]: { sku: 'NM-PACKER', name: 'Packaging station' },
  [id(9101)]: { sku: 'NM-SENSOR', name: 'Inductive sensor M12' },
  [id(9102)]: { sku: 'NM-SWITCH', name: 'Limit switch' },
  [id(9103)]: { sku: 'NM-DRIVE', name: 'Drive module' },
  [id(9104)]: { sku: 'NM-MOTOR-48', name: 'Servo motor' },
};
const labels: Record<string, [string, string]> = {
  [id(9100)]: [id(9110), 'v1.1'],
  [id(9101)]: [id(9111), 'v1.0'],
  [id(9102)]: [id(9112), 'v2.0'],
  [id(9103)]: [id(9113), 'v1.0'],
  [id(9104)]: [id(9114), 'v1.0'],
};

test('fixture: a serial number opens what was delivered, what is installed now and the retrofit', async ({
  page,
  baseURL,
}) => {
  const lookups: string[] = [];
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    [
      'inventory.instance.read',
      'master-data.article.read',
      'master-data.partner.read',
    ],
    (route, url) => {
      const path = url.pathname;
      if (route.request().method() !== 'GET') return undefined;
      if (path === '/v1/inventory/instances') {
        const serial = url.searchParams.get('serial_number') ?? '';
        lookups.push(serial);
        return route.fulfill({
          json: { items: serial === unit.serial_number ? [unit] : [] },
        });
      }
      if (path === `/v1/inventory/instances/${unit.instance_id}/changes`)
        return route.fulfill({
          json: {
            revision: 1,
            delivered_components: [sensor('4')],
            current_components: [sensor('2'), limitSwitch('2'), drive],
            items: [
              {
                revision: 1,
                changed_by: id(9400),
                changed_at: '2026-12-16T09:40:00Z',
                command: {
                  command_id: id(9401),
                  expected_revision: 0,
                  kind: 'retrofit',
                  performed_on: '2026-12-15',
                  reason: 'End-position sensors replaced with limit switches.',
                  removed: [sensor('2')],
                  installed: [limitSwitch('2')],
                },
              },
            ],
            next_after_revision: null,
          },
        });
      const versions = /^\/v1\/articles\/([^/]+)\/versions$/.exec(path);
      if (versions) {
        const [version, label] = labels[versions[1]];
        return route.fulfill({
          json: {
            article_id: versions[1],
            current_version_id: version,
            items: [
              {
                id: version,
                article_id: versions[1],
                label,
                state: 'released',
                files: [],
                revision: 1,
                created_at: '2026-10-01T08:00:00Z',
              },
            ],
          },
        });
      }
      const article = /^\/v1\/articles\/([^/]+)$/.exec(path);
      if (article)
        return route.fulfill({
          json: { id: article[1], revision: 1, ...articles[article[1]] },
        });
      return undefined;
    },
  );

  const query = `tenant=${scope.tenant_id}&organization=${scope.organization_id}`;
  // In-app navigation keeps the fixture session.
  const open = (serial: string) =>
    page.evaluate((url) => {
      history.pushState({}, '', url);
      dispatchEvent(new PopStateEvent('popstate'));
    }, `/delivered-units/${serial}?${query}`);
  await open('PS-7');
  const facts = page.locator('dl.entity-details');
  await expect(facts).toContainText('NM-PACKER · Packaging station');
  await expect(facts).toContainText('v1.1');

  const now = page.getByRole('region', { name: 'Installed now' });
  await expect(now).toContainText('NM-SWITCH');
  await expect(now).toContainText('v2.0');
  // The drive's motor sits indented under the drive, with its number.
  await expect(now.getByRole('row').last()).toContainText('↳');
  await expect(now.getByRole('row').last()).toContainText('M-5');
  const delivered = page.getByRole('region', { name: 'As delivered' });
  await expect(delivered).toContainText('4 EA');
  await expect(delivered).not.toContainText('NM-SWITCH');
  const entries = page.getByRole('region', { name: 'Service and retrofits' });
  await expect(entries).toContainText('Retrofit');
  await expect(entries).toContainText('Dec 15, 2026');
  await expect(entries).toContainText(
    '2 EA NM-SENSOR · Inductive sensor M12 v1.0',
  );
  // Recording needs its own permission.
  await expect(
    page.getByRole('button', { name: 'Record service' }),
  ).toHaveCount(0);

  // An unknown serial number says so plainly.
  await open('PS-8');
  await expect(
    page.getByText('No delivered unit has this serial number in this company.'),
  ).toBeVisible();
  expect(lookups).toEqual(['PS-7', 'PS-8']);
  expect(unexpected.filter((call) => !call.includes('/partners/'))).toEqual([]);
});

test('fixture: a part replacement goes to Inventory; a stale revision reloads the unit', async ({
  page,
  baseURL,
}) => {
  let revision = 0;
  const posts: Record<string, unknown>[] = [];
  await openFixtureWorkspace(
    page,
    baseURL,
    [
      'inventory.instance.read',
      'inventory.instance.change',
      'master-data.article.read',
    ],
    (route, url) => {
      const path = url.pathname;
      const method = route.request().method();
      if (path === '/v1/inventory/instances')
        return route.fulfill({ json: { items: [unit] } });
      if (path === `/v1/inventory/instances/${unit.instance_id}/changes`) {
        if (method === 'POST') {
          const body = route.request().postDataJSON();
          posts.push(body);
          // Someone else recorded first: the second attempt is stale.
          if (posts.length === 1) {
            revision = 1;
            return route.fulfill({ status: 409, json: { code: 'stale' } });
          }
          return route.fulfill({
            status: 201,
            json: {
              revision: 2,
              changed_by: id(9400),
              changed_at: '2026-12-18T10:00:00Z',
              command: body,
            },
          });
        }
        return route.fulfill({
          json: {
            revision,
            delivered_components: [drive],
            current_components: [drive],
            items: [],
            next_after_revision: null,
          },
        });
      }
      if (path === '/v1/articles:find-by-sku')
        return route.fulfill({
          json: { id: id(9104), ...articles[id(9104)] },
        });
      const versions = /^\/v1\/articles\/([^/]+)\/versions$/.exec(path);
      if (versions) {
        const [version, label] = labels[versions[1]];
        return route.fulfill({
          json: {
            article_id: versions[1],
            current_version_id: version,
            items: [
              {
                id: version,
                article_id: versions[1],
                label,
                state: 'released',
                files: [],
                revision: 1,
                created_at: '2026-10-01T08:00:00Z',
              },
            ],
          },
        });
      }
      const article = /^\/v1\/articles\/([^/]+)$/.exec(path);
      if (article)
        return route.fulfill({
          json: { id: article[1], revision: 1, ...articles[article[1]] },
        });
      return undefined;
    },
  );
  await page.evaluate((url) => {
    history.pushState({}, '', url);
    dispatchEvent(new PopStateEvent('popstate'));
  }, `/delivered-units/PS-7?tenant=${scope.tenant_id}&organization=${scope.organization_id}`);

  const replace = async () => {
    await page.getByRole('button', { name: 'Record service' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Kind').selectOption('part_replaced');
    await dialog.getByLabel('Work done').fill('Motor replaced.');
    // The motor inside the drive.
    await dialog.getByLabel('Part', { exact: true }).selectOption('0.0');
    await expect(dialog.getByLabel('Article number')).toHaveValue(
      'NM-MOTOR-48',
    );
    await expect(
      dialog.getByText('NM-MOTOR-48 · Servo motor', { exact: true }),
    ).toBeVisible();
    await dialog.getByLabel('Serial number').fill('M-6');
    await dialog.getByRole('button', { name: 'Record' }).click();
    return dialog;
  };
  const dialog = await replace();
  await expect(dialog).toContainText('changed in the meantime');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await replace();
  await expect(page.getByText('Service recorded.')).toBeVisible();

  // The inner part changes by taking the drive out and putting it back.
  const [stale, recorded] = posts;
  expect(stale['expected_revision']).toBe(0);
  expect(recorded).toMatchObject({
    expected_revision: 1,
    kind: 'part_replaced',
    removed: [{ article_id: id(9103), serial_number: 'D-17' }],
    installed: [
      {
        article_id: id(9103),
        serial_number: 'D-17',
        components: [
          {
            article_id: id(9104),
            serial_number: 'M-6',
            quantity: { value: '1' },
          },
        ],
      },
    ],
  });
  expect(recorded['removed']).not.toHaveProperty('0.components');
  expect(recorded['command_id']).not.toBe(stale['command_id']);
});

test('fixture: an article lists the delivered machines it is installed in', async ({
  page,
  baseURL,
}) => {
  const queries: string[] = [];
  await openFixtureWorkspace(
    page,
    baseURL,
    ['inventory.instance.read', 'master-data.article.read'],
    (route, url) => {
      const path = url.pathname;
      if (path === '/v1/inventory/instances') {
        queries.push(url.search);
        return route.fulfill({
          json: {
            items: [unit],
            total: url.searchParams.get('current') === 'true' ? 73 : 1,
          },
        });
      }
      if (path === `/v1/articles/${id(9104)}/versions`)
        return route.fulfill({
          json: {
            article_id: id(9104),
            current_version_id: id(9114),
            items: [
              {
                id: id(9114),
                article_id: id(9104),
                label: 'v1.0',
                state: 'released',
                files: [],
                revision: 1,
                created_at: '2026-10-01T08:00:00Z',
              },
            ],
          },
        });
      if (path === `/v1/articles/${id(9104)}`)
        return route.fulfill({
          json: { id: id(9104), revision: 1, ...articles[id(9104)] },
        });
      return undefined;
    },
  );
  await page.evaluate(
    (url) => {
      history.pushState({}, '', url);
      dispatchEvent(new PopStateEvent('popstate'));
    },
    `/products/${id(9104)}?tenant=${scope.tenant_id}&organization=${scope.organization_id}#delivered`,
  );
  const panel = page.getByRole('region', {
    name: 'Delivered machines with this article',
  });
  await expect(panel.getByRole('link', { name: 'PS-7' })).toBeVisible();
  await expect(panel).toContainText('Showing the newest 1 of 73 machines.');
  await panel.getByRole('button', { name: 'As delivered' }).click();
  await expect(panel).not.toContainText('Showing the newest');
  await panel.getByLabel('Version').selectOption('v1.0');
  await expect
    .poll(() => queries.at(-1))
    .toContain(`contains_version_id=${id(9114)}`);
  expect(queries[0]).toBe(`?contains_article_id=${id(9104)}&current=true`);
  expect(queries[1]).toContain('current=false');
});
