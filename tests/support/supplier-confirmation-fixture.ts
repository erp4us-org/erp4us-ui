import { expect, type Page } from '@playwright/test';
import { openWorkspaceAccess } from './workspace-preferences';

export const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
export const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const other = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
export const plan = '00000000-0000-4000-8000-000000000100';
export const order = '00000000-0000-4000-8000-000000000101';
export const line = '00000000-0000-4000-8000-000000000102';
// The purchase order line opens its confirmation with these IDs.
export const linked = `/supplier-confirmations?plan=${plan}&order=${order}&line=${line}`;
export const supplier = '00000000-0000-4000-8000-000000000103';
export const read = 'procurement.purchase-order.read';
export const write = 'procurement.purchase-order.confirmation.write';
const orders = `/procurement/proposals/by-plan/${plan}/purchase-orders`;
export const confirmationPreview = `${orders}/confirmation-preview`;
export const previewPath = `**/v2${confirmationPreview}`;
export const confirmationLine = `${orders}/${order}/lines/${line}/supplier-confirmation`;
export const confirmationPath = new RegExp(`/v[12]${confirmationLine}$`);
export const date = '2027-03-17';
export const requested = {
  date: '2027-03-12',
  actor_id: '00000000-0000-4000-8000-000000000104',
  terms_revision: 2,
};
export const source = `Supplier: SUP-1042\nPurchase order: ${order}\nLine: ${line}\nQuantity: 20 EA\nDelivery date: ${date}\n`;
export const applyName = 'Confirm and apply date';
export const reviewName = 'Review the supplier confirmation';

export async function signIn(
  page: Page,
  permissions = [read, write],
  directPath?: string,
  credential = 'synthetic-confirmation-buyer',
) {
  await page.route(`**/v1${confirmationPreview}`, () => {
    throw new Error('Review must use the Procurement v2 preview');
  });
  page.on('request', (request) => {
    if (confirmationPath.test(request.url())) {
      const version = request.method() === 'GET' ? 'v2' : 'v1';
      expect(new URL(request.url()).pathname).toBe(
        `/${version}${confirmationLine}`,
      );
    }
  });
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [organization, other].map((organization_id) => ({
          tenant_id: tenant,
          organization_id,
          permissions,
        })),
      },
    }),
  );
  await page.goto(directPath ?? '/local-access');
  if (directPath) await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(credential);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await expect(page.getByLabel('Company and organization')).toBeVisible();
  if (directPath) await page.goBack();
}

export const extractedField = (value: string, lineNumber: number) => ({
  status: 'extracted',
  value,
  source_lines: [lineNumber],
});

export function preview(pieces = '20', proposed = date) {
  return {
    plan_id: plan,
    extracted: {
      supplier_code: extractedField('SUP-1042', 1),
      purchase_order_id: extractedField(order, 2),
      purchase_line_id: extractedField(line, 3),
      proposed_pieces: extractedField(pieces, 4),
      proposed_delivery_date: extractedField(proposed, 5),
      unrecognized_lines: [],
    },
    resolution: {
      status: 'matched',
      quantity_differs: pieces !== '20',
      line: {
        purchase_order_id: order,
        purchase_line_id: line,
        supplier: {
          id: supplier,
          code: 'SUP-1042',
          name: 'Synthetic bearings',
        },
        sku: 'NM-31',
        revision: null,
        unit: 'EA',
        ordered_pieces: '20',
      },
    },
  };
}

export const state = (
  revision = 0,
  current: string | null = null,
  requestedDelivery: typeof requested | null = null,
) => ({
  revision,
  confirmed_delivery_date: current,
  requested_delivery: requestedDelivery,
});

export const reviewResponse = (
  review = preview(),
  current_confirmation: ReturnType<typeof state> | null = state(),
) => ({ review, current_confirmation });
