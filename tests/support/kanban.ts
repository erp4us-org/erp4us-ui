import { expect, type Locator, type Page } from '@playwright/test';

export function kanbanActions(page: Page) {
  const main = page.getByRole('main');
  const action = (name: string) =>
    main.getByRole('button', { name, exact: true });
  return { main, action };
}

export async function reviewKanbanSetup(
  page: Page,
  sku: string,
  source: { warehouse: string; bin: string },
  destination: { warehouse: string; bin: string },
) {
  const { main, action } = kanbanActions(page);
  await main
    .getByRole('link', { name: 'Set up a replenishment point' })
    .click();
  // Every owner accepts at most 32 SKU characters (erp4us#645).
  await expect(main.getByLabel('Exact item SKU')).toHaveAttribute(
    'maxlength',
    '32',
  );
  await main.getByLabel('Exact item SKU').fill(sku);
  await main.getByLabel('Material revision').fill('A');
  await main.getByLabel('Container size (whole EA)').fill('1000');
  await main
    .getByLabel('Source warehouse')
    .selectOption({ label: source.warehouse });
  await main
    .getByLabel('Destination warehouse')
    .selectOption({ label: destination.warehouse });
  await main
    .getByRole('combobox', { name: 'Source bin', exact: true })
    .selectOption({ label: source.bin });
  await main
    .getByRole('combobox', { name: 'Destination bin', exact: true })
    .selectOption({ label: destination.bin });
  await action('Review point settings').press('Enter');
}

export async function selectKanbanSnapshots(main: Locator) {
  const source = main.getByRole('checkbox', {
    name: /Select this snapshot.*Source bin/,
  });
  const destination = main.getByRole('checkbox', {
    name: /Select this snapshot.*Destination bin/,
  });
  const review = main.getByRole('button', {
    name: 'Review refill',
    exact: true,
  });
  await source.press('Space');
  await expect(source).toBeChecked();
  await expect(review).toBeDisabled();
  await destination.press('Space');
  await expect(destination).toBeChecked();
  await expect(review).toBeEnabled();
  await review.press('Enter');
}
