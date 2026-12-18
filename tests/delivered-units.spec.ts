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
const articles: Record<string, { sku: string; name: string }> = {
  [id(9100)]: { sku: 'NM-PACKER', name: 'Packaging station' },
  [id(9101)]: { sku: 'NM-SENSOR', name: 'Inductive sensor M12' },
  [id(9102)]: { sku: 'NM-SWITCH', name: 'Limit switch' },
};
const labels: Record<string, [string, string]> = {
  [id(9100)]: [id(9110), 'v1.1'],
  [id(9101)]: [id(9111), 'v1.0'],
  [id(9102)]: [id(9112), 'v2.0'],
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
            current_components: [sensor('2'), limitSwitch('2')],
            items: [
              {
                revision: 1,
                changed_by: id(9400),
                changed_at: '2026-12-16T09:40:00Z',
                command: {
                  command_id: id(9401),
                  expected_revision: 0,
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
  const delivered = page.getByRole('region', { name: 'As delivered' });
  await expect(delivered).toContainText('4 EA');
  await expect(delivered).not.toContainText('NM-SWITCH');
  await expect(
    page.getByRole('region', { name: 'Service and retrofits' }),
  ).toContainText('2 EA NM-SENSOR v1.0');

  // An unknown serial number says so plainly.
  await open('PS-8');
  await expect(
    page.getByText('No delivered unit has this serial number in this company.'),
  ).toBeVisible();
  expect(lookups).toEqual(['PS-7', 'PS-8']);
  expect(unexpected.filter((call) => !call.includes('/partners/'))).toEqual([]);
});
