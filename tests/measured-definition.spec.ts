import { expect, test, type Page, type Route } from '@playwright/test';
import { openFixtureWorkspace } from './walkthrough/fixture';

const actor = '00000000-0000-4000-8000-000000000501';
const pin = (
  sku: string,
  revision: string | null,
  role: string,
  article: number,
  increment: string,
) => ({
  item: { sku, revision },
  role,
  article_id: `00000000-0000-4000-8000-00000000060${article}`,
  unit_roles_revision: 1,
  stock_increment: { value: increment, unit: 'KG' },
});
const definition = {
  sku: 'NM-GRANULATE',
  revision: 'R1',
  released_by: actor,
  materials: [
    pin('NM-PELLETS', null, 'input', 1, '0.125'),
    pin('NM-GRANULATE', 'R1', 'good_output', 2, '1'),
    pin('NM-FINES', null, 'stockable_residue', 3, '0.5'),
  ],
};
const path = '/v2/manufacturing/measured-definitions/NM-GRANULATE/R1';

async function open(
  page: Page,
  baseURL: string | undefined,
  permissions: string[],
  respond: (route: Route, url: URL) => Promise<void> | undefined,
) {
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['manufacturing.plan.read', ...permissions],
    (route, url) => {
      if (url.pathname.startsWith('/v2/manufacturing/'))
        return respond(route, url);
      if (url.pathname === '/v1/manufacturing/products')
        return route.fulfill({ json: [] });
      return undefined;
    },
  );
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Manufacturing', exact: true })
    .click();
  return {
    panel: page.getByRole('region', { name: 'Measured material definitions' }),
    unexpected,
  };
}

test('fixture: a measured definition is read and previews its gross input without writing', async ({
  page,
  baseURL,
}) => {
  const bodies: unknown[] = [];
  const { panel, unexpected } = await open(
    page,
    baseURL,
    ['manufacturing.measured-run.read'],
    (route, url) => {
      const method = route.request().method();
      if (method === 'GET' && url.pathname === path)
        return route.fulfill({ json: definition });
      if (
        method === 'POST' &&
        url.pathname === `${path}/requirements:preview`
      ) {
        const body = route.request().postDataJSON();
        bodies.push(body);
        if (body.target_output.value === '70.5')
          return route.fulfill({ status: 422 });
        return route.fulfill({
          json: {
            definition_sku: 'NM-GRANULATE',
            definition_revision: 'R1',
            planned_yield: '0.7',
            target_output: body.target_output,
            input: definition.materials[0],
            gross_input: { value: '101.5', unit: 'KG' },
            rounded_up: true,
          },
        });
      }
      return route.fulfill({ status: 404 });
    },
  );
  await panel.getByLabel('Good output SKU').fill('NM-GRANULATE');
  await panel.getByLabel('Definition revision').fill('R1');
  await panel.getByRole('button', { name: 'Read definition' }).click();
  const table = panel.getByRole('table', {
    name: 'Materials and frozen stock increments',
  });
  await expect(table.getByRole('row')).toHaveCount(4);
  await expect(table.getByRole('row', { name: /NM-PELLETS/ })).toContainText(
    'Input',
  );
  await expect(table.getByRole('row', { name: /NM-PELLETS/ })).toContainText(
    'unversioned',
  );
  await expect(table.getByRole('row', { name: /NM-FINES/ })).toContainText(
    '0.5 kg',
  );

  const target = panel.getByLabel('Target good output (kg)');
  await target.fill('0');
  await panel.getByRole('button', { name: 'Preview gross input' }).click();
  await expect(panel).toContainText('Enter a positive KG quantity');
  expect(bodies).toEqual([]);

  await target.fill('70.5');
  await panel.getByRole('button', { name: 'Preview gross input' }).click();
  await expect(panel).toContainText('Manufacturing rejected the target');

  await target.fill('71');
  await panel.getByRole('button', { name: 'Preview gross input' }).click();
  await expect(panel).toContainText('101.5 kg');
  await expect(panel).toContainText('Rounded up to the next input increment');
  await expect(panel).toContainText('70%');
  expect(bodies.at(-1)).toEqual({ target_output: { value: '71', unit: 'KG' } });
  expect(unexpected).toEqual([]);
});

test('fixture: missing, mismatched and yield-less measured definitions stay distinct', async ({
  page,
  baseURL,
}) => {
  const replies: Parameters<Route['fulfill']>[0][] = [
    { status: 404 },
    // Another revision is not the requested definition.
    { json: { ...definition, revision: 'R2' } },
    { json: definition },
  ];
  const { panel } = await open(
    page,
    baseURL,
    ['manufacturing.measured-run.read'],
    (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status: 409 })
        : route.fulfill(replies.shift() ?? { status: 503 }),
  );
  await panel.getByLabel('Good output SKU').fill('nm-granulate');
  await panel.getByLabel('Definition revision').fill('R1');
  const read = panel.getByRole('button', { name: 'Read definition' });
  await read.click();
  await expect(panel).toContainText('Enter an uppercase SKU');
  await panel.getByLabel('Good output SKU').fill('NM-GRANULATE');
  await read.click();
  await expect(panel).toContainText('No released definition');
  await read.click();
  await expect(panel).toContainText('does not match the request');
  await expect(panel.getByRole('table')).toHaveCount(0);
  await read.click();
  await expect(panel.getByRole('table')).toBeVisible();
  await panel.getByLabel('Target good output (kg)').fill('70');
  await panel.getByRole('button', { name: 'Preview gross input' }).click();
  await expect(panel).toContainText('has no planned yield');
});

test('fixture: without the measured read grant the panel is absent', async ({
  page,
  baseURL,
}) => {
  const { panel } = await open(page, baseURL, [], (route) =>
    route.fulfill({ json: definition }),
  );
  await expect(
    page.getByRole('heading', { name: 'Manufacturing' }).first(),
  ).toBeVisible();
  await expect(panel).toHaveCount(0);
});

test('fixture: a missing planned yield is set explicitly once and then used by the preview', async ({
  page,
  baseURL,
}) => {
  const writes: unknown[] = [];
  let stored: string | null = null;
  const { panel } = await open(
    page,
    baseURL,
    ['manufacturing.measured-run.read', 'manufacturing.measured-run.release'],
    (route, url) => {
      const method = route.request().method();
      if (method === 'GET') return route.fulfill({ json: definition });
      if (method === 'PUT' && url.pathname === `${path}/planned-yield`) {
        const body = route.request().postDataJSON();
        writes.push(body);
        if (writes.length === 1) return route.fulfill({ status: 503 });
        stored = body.planned_yield;
        return route.fulfill({ status: 201, json: body });
      }
      if (!stored) return route.fulfill({ status: 409 });
      return route.fulfill({
        json: {
          definition_sku: 'NM-GRANULATE',
          definition_revision: 'R1',
          planned_yield: stored,
          target_output: { value: '70', unit: 'KG' },
          input: definition.materials[0],
          gross_input: { value: '100', unit: 'KG' },
          rounded_up: false,
        },
      });
    },
  );
  await panel.getByLabel('Good output SKU').fill('NM-GRANULATE');
  await panel.getByLabel('Definition revision').fill('R1');
  await panel.getByRole('button', { name: 'Read definition' }).click();
  await panel.getByLabel('Target good output (kg)').fill('70');
  const preview = panel.getByRole('button', { name: 'Preview gross input' });
  await preview.click();
  await expect(panel).toContainText('has no planned yield');

  const yieldInput = panel.getByLabel(/^Planned yield/);
  await expect(yieldInput).toHaveAccessibleDescription(
    /permanent for this definition revision/,
  );
  await yieldInput.fill('70%');
  const save = panel.getByRole('button', { name: 'Set planned yield' });
  await save.click();
  await expect(panel).toContainText('Enter a decimal greater than 0');
  expect(writes).toEqual([]);

  await yieldInput.fill('0.7');
  await save.click();
  await expect(panel).toContainText('Manufacturing could not be reached');
  await save.click();
  await expect(panel).toContainText('Planned yield saved.');
  expect(writes).toEqual([{ planned_yield: '0.7' }, { planned_yield: '0.7' }]);
  await expect(save).toHaveCount(0);

  await preview.click();
  await expect(panel).toContainText('100 kg');
  await expect(panel).toContainText('Exact multiple of the input increment.');
});

test('fixture: without the release grant no planned yield is offered', async ({
  page,
  baseURL,
}) => {
  const { panel } = await open(
    page,
    baseURL,
    ['manufacturing.measured-run.read'],
    (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: definition })
        : route.fulfill({ status: 409 }),
  );
  await panel.getByLabel('Good output SKU').fill('NM-GRANULATE');
  await panel.getByLabel('Definition revision').fill('R1');
  await panel.getByRole('button', { name: 'Read definition' }).click();
  await panel.getByLabel('Target good output (kg)').fill('70');
  await panel.getByRole('button', { name: 'Preview gross input' }).click();
  await expect(panel).toContainText('has no planned yield');
  await expect(
    panel.getByRole('button', { name: 'Set planned yield' }),
  ).toHaveCount(0);
});
