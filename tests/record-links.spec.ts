import { expect, test, type Page } from '@playwright/test';
import { recordReturnTarget } from '../src/record-links';
import { connectStockReader } from './support/stock-threshold-signin';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const otherTenant = '7ce39b13-bd32-46be-8cf5-e2f2341dd853';
const otherOrganization = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const order = '242a290f-4bbc-438e-aefe-e3697a8bcd16';
const line = 'f77b278a-9b67-4c7e-b8ca-04ce05e84fb8';
const query = `tenant=${tenant}&organization=${organization}`;
const reservation = `/sales/orders/${order}/reservations/${line}?${query}`;
const ownerReservation = `/v1/inventory/reservations/${order}/${line}`;
const article = `/products/${order}`;
const draft = `/purchase-drafts/${order}`;
const quote = `/supplier-quote-drafts/${order}`;

test('sign-in return targets accept only supported routes and validated record scope', () => {
  for (const target of [
    '/products',
    '/partners',
    '/search',
    '/sales/orders',
    article,
    draft,
    `${draft}?${query}`,
    `${quote}?${query}`,
    `/partners/${order}?${query}`,
    `/partners/${order}?${query}&role=supplier`,
    `/partners?${query}&role=customer`,
    reservation,
  ]) {
    expect(recordReturnTarget(target)).toBe(target);
  }
  for (const target of [
    `//example.test${article}`,
    `/products;id=${order}`,
    `/auth/callback`,
    `${draft};preview=true?${query}`,
    `${draft}?tenant=${tenant}`,
    `${draft}?${query}&role=supplier`,
    `${draft}?${query}&organization=${organization}`,
    `${draft}?${query}&token=example`,
    quote,
    `${quote}?tenant=${tenant}`,
    `${quote}?${query}&review_token=example`,
    `${quote}?${query}&tenant=${otherTenant}`,
    `${quote}?${query}#history`,
    `/supplier-quote-drafts/not-a-uuid?${query}`,
    `/purchase-drafts/00000000-0000-0000-0000-000000000000?${query}`,
    `/purchase-drafts/${order.toUpperCase()}?${query}`,
    `/v1/procurement/manual-drafts/${order}?${query}`,
    `${article}?token=example`,
    `${article}?${query}&q=private+search`,
    `/partners/${order}?${query}&q=private+search`,
    `/partners?${query}&role=customer&q=private+search`,
    `/partners?${query}&role=customer&role=supplier`,
    `/partners?${query}&role=unknown`,
    `/partners?role=customer`,
    `${article}?${query}&role=customer`,
    `/partners/not-a-uuid?${query}`,
    `${article}?${query}&organization=${organization}`,
    `${article}?tenant=${tenant}`,
    `${reservation}#section`,
  ]) {
    expect(recordReturnTarget(target)).toBeNull();
  }
});

async function signInFromRecord(page: Page) {
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Local demo access' })
    .click();
  await page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
}

test('a direct reservation link waits for its verified company and organization and only reads', async ({
  page,
}) => {
  const permissions = [
    'inventory.reservation.read',
    'inventory.material-plan.read',
    'inventory.material-plan.create',
    'manufacturing.plan.read',
  ];
  let permitted = true;
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [
          {
            tenant_id: otherTenant,
            organization_id: otherOrganization,
            permissions,
          },
          {
            tenant_id: tenant,
            organization_id: organization,
            permissions: permitted ? permissions : [],
          },
        ],
      },
    }),
  );
  const reads: string[] = [];
  await page.route(
    new RegExp(`${ownerReservation}(?:/material-plan)?$`),
    (route) => {
      const request = route.request();
      expect(request.method()).toBe('GET');
      expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
      expect(request.headers()['x-erp4us-organization']).toBe(organization);
      const path = new URL(request.url()).pathname;
      reads.push(path);
      return path === ownerReservation
        ? route.fulfill({
            json: {
              order_id: order,
              line_id: line,
              warehouse_id: '90909090-9090-4090-8090-909090909090',
              source_event_id: '6ed2ef3a-ebe6-4748-81d1-ca06399fd826',
              sku: 'LINK-RECORD',
              product_revision: 'A',
              requested: '4',
              reserved: '1',
              outstanding: '3',
              unit: 'EA',
            },
          })
        : route.fulfill({ status: 404 });
    },
  );
  await connectStockReader(page, 'synthetic-reservation-reader');
  await page.goto(reservation);
  const heading = page.getByRole('heading', { name: 'LINK-RECORD · A' });
  await expect(page.getByRole('main')).toContainText(
    'You do not have permission to read reservations',
  );
  expect(reads).toEqual([]);
  await signInFromRecord(page);
  await expect(page).toHaveURL(reservation);
  await expect(page.getByRole('main')).toContainText(
    'Select the company and organization from the link',
  );
  expect(reads).toEqual([]);
  const scope = page.getByLabel('Company and organization');
  await expect(scope).toHaveValue('0');
  await scope.selectOption('1');
  await expect(heading).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Plan and reserve materials' }),
  ).toBeVisible();
  await expect
    .poll(() => reads)
    .toEqual([ownerReservation, `${ownerReservation}/material-plan`]);

  await scope.selectOption('0');
  await expect(heading).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Plan and reserve materials' }),
  ).toHaveCount(0);
  permitted = false;
  await page.reload();
  await signInFromRecord(page);
  await expect(page).toHaveURL(reservation);
  await expect(page.getByRole('main')).toContainText(
    'where you have permission to open this record',
  );
  await scope.selectOption('1');
  await expect(heading).toHaveCount(0);
  expect(reads).toHaveLength(2);
});
