import { expect, test, type Page } from '@playwright/test';
import { connectStockReader } from './support/stock-threshold-signin';

const enabled = process.env.ERP4US_STOCK_THRESHOLD_E2E === '1';

test.describe('live stock threshold: disposable Inventory owner', () => {
  test.skip(
    !enabled,
    'Requires the exact, separately provisioned Inventory owner and synthetic identity.',
  );

  test('both entry paths read Inventory; Inventory denies a mismatched configured warehouse', async ({
    page,
  }) => {
    const token = required('ERP4US_STOCK_THRESHOLD_TEST_TOKEN');
    const tenant = required('ERP4US_STOCK_THRESHOLD_TEST_TENANT');
    const organization = required('ERP4US_STOCK_THRESHOLD_TEST_ORGANIZATION');
    const warehouse = required('ERP4US_STOCK_THRESHOLD_TEST_WAREHOUSE');
    const otherWarehouse = 'fb8be6ef-f8da-4588-a58b-b8291645a003';
    const readButton = page.getByRole('button', {
      name: 'Check available stock',
    });
    const warehouseInput = page.getByLabel('Warehouse', { exact: true });

    async function check(selected: string, expectedStatus: number) {
      await warehouseInput.selectOption(selected);
      const read = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname ===
          `/v1/inventory/warehouses/${selected}/stock-threshold`,
      );
      await readButton.click();
      const response = await read;
      expect(response.status()).toBe(expectedStatus);
      expect(response.request().method()).toBe('GET');
      expect(response.headers()['cache-control']).toBe('no-store');
    }

    await configure(page, token, tenant, organization, warehouse);
    const goal = page.getByRole('textbox', { name: 'What do you want to do?' });
    await goal.fill('Welche Artikel haben weniger als 10 Stück auf Lager?');
    await goal.press('Enter');
    await expect(warehouseInput).toHaveValue('');
    await check(warehouse, 200);
    await expect(
      page.getByRole('row', { name: 'NM-1000 A 0 0 0' }),
    ).toBeVisible();
    await expect(page.getByText('NM-EXACT')).toHaveCount(0);
    await expect(page.getByText('NM-FOREIGN')).toHaveCount(0);

    await page.getByRole('link', { name: 'erp4us', exact: true }).click();
    await openWorkspaceConversation(page);
    await page
      .getByRole('link', { name: 'Check stock below a threshold' })
      .click();
    await check(warehouse, 200);
    await expect(
      page.getByRole('row', { name: 'NM-1000 A 0 0 0' }),
    ).toBeVisible();

    await configure(page, token, tenant, organization, otherWarehouse);
    await page
      .getByRole('link', { name: 'Check stock below a threshold' })
      .click();
    await check(otherWarehouse, 403);
    await expect(page.getByRole('main').getByRole('status')).toContainText(
      'Inventory denied access',
    );
    await expect(page.getByRole('table')).toHaveCount(0);
  });
});

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name} for disposable owner test`);
  return value;
}

async function configure(
  page: Page,
  token: string,
  tenant: string,
  organization: string,
  warehouse: string,
) {
  // Session and Inventory requests use the real owners; the test provides
  // the disposable bearer through the synthetic sign-in provider.
  await connectStockReader(page, token, {
    tenant_id: tenant,
    organization_id: organization,
    warehouse_id: warehouse,
  });
  await openWorkspaceConversation(page);
  await expect(
    page.getByRole('link', { name: 'Check stock below a threshold' }),
  ).toBeVisible();
}
import { openWorkspaceConversation } from './support/workspace-preferences';
