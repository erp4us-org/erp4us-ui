import { expect, type Page } from '@playwright/test';

export async function reviewStockRun(
  page: Page,
  sku: string,
  inputs: string[],
) {
  const main = page.getByRole('main');
  await main
    .getByRole('link', { name: new RegExp(sku) })
    .first()
    .click();
  await main.getByRole('link', { name: 'Record production actuals' }).click();
  await main
    .getByLabel('Production warehouse')
    .selectOption({ label: 'WORKSHOP · Machining warehouse' });
  await main
    .getByLabel('Production bin')
    .selectOption({ label: 'Shaft cell · CELL-01' });
  const first = sku === 'CUT-BLANK';
  await main.getByLabel('Planned output (EA)').fill(first ? '10' : '7');
  await main.getByLabel('Measured good output (EA)').fill('7');
  await main
    .getByLabel('Unexplained good-output shortfall (EA)')
    .fill(first ? '3' : '0');
  for (const reference of inputs)
    await main
      .getByLabel(new RegExp(`${reference}.*Measured input`))
      .fill(first ? '10' : '7');
  await main.getByRole('button', { name: 'Review completion' }).press('Enter');
  await expect(
    main.getByRole('heading', { name: 'Review completion' }),
  ).toBeFocused();
}

export async function recordStockRun(page: Page) {
  const main = page.getByRole('main');
  await main
    .getByRole('button', { name: 'Record reviewed completion' })
    .click();
  await expect(main.getByText('Recorded by Manufacturing')).toBeVisible();
  return new URL(page.url()).pathname.split('/').at(-1);
}

export async function reviewStockPosting(page: Page) {
  const main = page.getByRole('main');
  await main
    .getByRole('button', { name: 'Review stock posting' })
    .press('Enter');
  await expect(
    main.getByRole('heading', { name: 'Review stock posting' }),
  ).toBeFocused();
}
