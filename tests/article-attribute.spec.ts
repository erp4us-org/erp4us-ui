import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { decodeAttributeConstraint } from '../src/article-classification-api';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const attributes = '/products/classifications/attributes';
const owner = '/v1/classification/attributes';
const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const otherOrganization = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const read = 'master-data.classification.read';
const define = 'master-data.classification.define';

test('bounded definition decoding preserves zero and rejects inverted exact decimal endpoints', () => {
  const decimal = { type: 'decimal', unit: 'G' };
  const min = '999999999999999999.999997';
  const max = '999999999999999999.999998';
  const bounded = { ...decimal, range: { min, max } };
  const zero = { type: 'integer', range: { min: 0, max: 0 } };
  expect(decodeAttributeConstraint(bounded)).toEqual(bounded);
  expect(
    decodeAttributeConstraint({ ...decimal, range: { min: max, max: min } }),
  ).toBeNull();
  expect(decodeAttributeConstraint({ ...decimal, range: { min } })).toBeNull();
  expect(decodeAttributeConstraint(zero)).toEqual(zero);
  expect(decodeAttributeConstraint({ type: 'integer' })).toEqual({
    type: 'integer',
  });
});

async function signIn(
  page: Page,
  destination: string,
  permissions = [read, define],
) {
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: 'bf8e6e2b-62eb-41b8-8dc6-000000000221',
        grants: [
          { tenant_id: tenant, organization_id: organization, permissions },
          {
            tenant_id: tenant,
            organization_id: otherOrganization,
            permissions: [read],
          },
        ],
      },
    }),
  );
  await page.goto(destination);
  await openWorkspaceAccess(page, { returning: true });
  await page.getByLabel('Demo token').fill('synthetic-attribute-authoring');
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
}

for (const type of ['enum', 'multi_select'] as const) {
  test(`${type}: a keyboard review sends the exact immutable proposal only on Apply, then reopens both locale views`, async ({
    page,
  }) => {
    const definition = {
      name: 'Nominal finish',
      constraint:
        type === 'enum'
          ? { type, allowed_values: ['  Steel ', 'Brass'] }
          : {
              type,
              allowed_ids: ['oiled', 'sanded', 'sealed'],
              max_selections: 2,
            },
    };
    const localizations = {
      de: { label: 'Oberfläche', synonyms: ['Beschichtung'] },
      en: { label: 'Surface finish', synonyms: ['Coating'] },
    };
    let writtenPath = '';
    let writes = 0;
    const reads: string[] = [];
    await page.route(`**${owner}/**`, async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
      expect(request.headers()['x-erp4us-organization']).toBe(organization);
      if (request.method() === 'PUT') {
        writes++;
        writtenPath = url.pathname;
        expect(writtenPath).toMatch(
          /\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        );
        expect(
          request.headers()['x-erp4us-classification-types'],
        ).toBeUndefined();
        expect(request.headers()['x-erp4us-classification-multi-select']).toBe(
          type === 'multi_select' ? 'true' : undefined,
        );
        expect(request.postData()).toBe(
          JSON.stringify({ ...definition, localizations }),
        );
        return route.fulfill({ status: 201, json: definition });
      }
      expect(request.method()).toBe('GET');
      expect(request.headers()['x-erp4us-classification-multi-select']).toBe(
        'true',
      );
      expect(url.pathname).toBe(`${writtenPath}/localized`);
      const locale = url.searchParams.get('locale');
      if (locale !== 'de' && locale !== 'en')
        throw new Error('Expected an exact locale');
      reads.push(locale);
      await route.fulfill({
        json: { resource: definition, locale, ...localizations[locale] },
      });
    });
    await signIn(page, attributes);
    await page
      .getByRole('link', { name: 'Create a reusable attribute' })
      .press('Enter');
    await page.getByLabel('Canonical name').fill(definition.name);
    await page.getByLabel('Value type').selectOption(type);
    const review = page.getByRole('button', { name: 'Review definition' });
    if (type === 'enum') {
      await page.getByLabel('Allowed values').fill('  Steel \nBrass');
    } else {
      const ids = page.getByLabel('Allowed choice IDs');
      const limit = page.getByLabel('Maximum selections');
      for (const invalid of [
        'Oiled',
        'oiled\n oiled',
        'oiled\noiled',
        'oiled\n',
      ]) {
        await ids.fill(invalid);
        await review.press('Enter');
        await expect(ids).toBeFocused();
      }
      await ids.fill('sealed\noiled\nsanded');
      await limit.fill('4');
      await review.press('Enter');
      await expect(limit).toBeFocused();
      await limit.fill('2');
    }
    for (const [language, translation] of [
      ['German (DE)', localizations.de],
      ['English (EN)', localizations.en],
    ] as const) {
      const group = page.getByRole('group', { name: language });
      await group.getByLabel('Label (optional)').fill(translation.label);
      await group.getByLabel('Synonyms').fill(translation.synonyms.join('\n'));
    }
    await page.setViewportSize({ width: 390, height: 900 });
    expect(
      (await new AxeBuilder({ page }).include('main').analyze()).violations,
    ).toEqual([]);
    await review.press('Enter');
    const heading = page.getByRole('heading', {
      name: 'Reviewed attribute definition',
    });
    await expect(heading).toBeFocused();
    await expect(page.locator('pre')).toHaveText(
      JSON.stringify({ ...definition, localizations }),
    );
    expect(writes).toBe(0);
    expect(reads).toEqual([]);
    const apply = page.getByRole('button', { name: 'Apply definition' });
    await page.keyboard.press('Tab');
    await expect(apply).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(
      page.getByText(/Master Data confirms the reviewed definition/),
    ).toBeVisible();
    expect(writes).toBe(1);
    expect([...reads].sort()).toEqual(['de', 'en']);
    const link = page.getByRole('link', {
      name: 'Open exact attribute definition',
    });
    await expect(link).toHaveAttribute(
      'href',
      `${attributes}/${writtenPath.split('/').at(-1)}/revisions/1?tenant=${tenant}&organization=${organization}`,
    );
    await link.press('Enter');
    await expect(page.getByText('Coating', { exact: true })).toBeVisible();
    await setWorkspaceLanguage(page, 'de');
    await expect(page.getByText('Beschichtung', { exact: true })).toBeVisible();
    if (type === 'multi_select') {
      const main = page.getByRole('main');
      await expect(main.getByText('oiled', { exact: true })).toBeVisible();
      await expect(
        main.getByText('Maximale Anzahl ausgewählter Werte: 2'),
      ).toBeVisible();
    }
    expect(writes).toBe(1);
  });
}

test('definition review rejects duplicate, malformed and oversized inputs without a write', async ({
  page,
}) => {
  const requests: string[] = [];
  await page.route(`**${owner}/**`, (route) => {
    requests.push(route.request().method());
    return route.fulfill({ status: 500 });
  });
  await signIn(page, `${attributes}/new`);
  const review = page.getByRole('button', { name: 'Review definition' });
  const name = page.getByLabel('Canonical name');
  const type = page.getByLabel('Value type');
  await name.fill('   ');
  await review.press('Enter');
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await name.fill('Mass');
  await type.selectOption('decimal');
  const unit = page.getByLabel('Unit', { exact: true });
  await unit.fill('kg');
  await review.press('Enter');
  await expect(unit).toHaveAttribute('aria-invalid', 'true');
  await unit.fill('KG');
  await review.press('Enter');
  await expect(page.locator('pre')).toHaveText(
    '{"name":"Mass","constraint":{"type":"decimal","unit":"KG"}}',
  );
  await page.getByRole('button', { name: 'Back to editing' }).press('Enter');
  await type.selectOption('enum');
  const choices = page.getByLabel('Allowed values');
  await choices.fill('Steel\nSteel');
  await review.press('Enter');
  await expect(choices).toHaveAttribute('aria-invalid', 'true');
  await choices.fill('Steel\nBrass');
  const group = page.getByRole('group', { name: 'German (DE)' });
  const label = group.getByLabel('Label (optional)');
  const synonyms = group.getByLabel('Synonyms');
  await synonyms.fill('Werkstoff');
  await review.press('Enter');
  await expect(label).toHaveAttribute('aria-invalid', 'true');
  await label.fill('Werkstoff');
  await review.press('Enter');
  await expect(synonyms).toHaveAttribute('aria-invalid', 'true');
  await synonyms.fill('');
  await choices.fill(
    Array.from(
      { length: 16 },
      (_, index) => `${index}${'🧪'.repeat(100)}`,
    ).join('\n'),
  );
  await review.press('Enter');
  await expect(
    page.getByText(/exceed the Master Data request size limit/),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Apply definition' }),
  ).toHaveCount(0);
  expect(requests).toEqual([]);
});

for (const status of [409, 503]) {
  test(`HTTP ${status} requires exact localized recovery with no repeat PUT`, async ({
    page,
  }) => {
    const requests: string[] = [];
    const resource = {
      name: 'Nominal mass',
      constraint: {
        type: 'decimal',
        unit: 'G',
        range: { min: '0', max: '9007199254740993.000001' },
      },
    };
    let path = '';
    let readback = false;
    await page.route(`**${owner}/**`, (route) => {
      const request = route.request();
      const url = new URL(request.url());
      expect(request.headers()['x-erp4us-classification-constraints']).toBe(
        'numeric-range',
      );
      if (request.method() === 'PUT') {
        expect(request.postDataJSON()).toEqual(resource);
        requests.push('PUT');
        path = url.pathname;
        return route.fulfill({ status });
      }
      expect(url.pathname).toBe(`${path}/localized`);
      const locale = url.searchParams.get('locale');
      requests.push(`GET ${locale}`);
      if (locale === 'de' && !readback) return route.fulfill({ status: 503 });
      return route.fulfill({
        json: {
          resource:
            status === 409
              ? { ...resource, constraint: { type: 'decimal', unit: 'G' } }
              : resource,
          locale,
          label: resource.name,
          synonyms: [],
        },
      });
    });
    await signIn(page, `${attributes}/new`);
    await page.getByLabel('Canonical name').fill(resource.name);
    await page.getByLabel('Value type').selectOption('decimal');
    await page.getByLabel('Unit', { exact: true }).fill('G');
    const lower = page.getByLabel('Lower bound');
    const upper = page.getByLabel('Upper bound');
    const review = page.getByRole('button', { name: 'Review definition' });
    await lower.fill('0');
    await review.press('Enter');
    await expect(upper).toBeFocused();
    await expect(upper).toHaveAttribute('aria-invalid', 'true');
    expect(requests).toEqual([]);
    await upper.fill('9007199254740993,000001');
    if (status === 503) {
      await page.setViewportSize({ width: 390, height: 900 });
      expect(
        (await new AxeBuilder({ page }).include('main').analyze()).violations,
      ).toEqual([]);
    }
    await review.press('Enter');
    await expect(page.locator('pre')).toHaveText(JSON.stringify(resource));
    expect(requests).toEqual([]);
    await page.getByRole('button', { name: 'Apply definition' }).press('Enter');
    await expect(page.getByText(/The outcome is unknown/)).toBeVisible();
    expect(requests[0]).toBe('PUT');
    expect(requests.slice(1).sort()).toEqual(['GET de', 'GET en']);
    await expect(
      page.getByRole('button', { name: 'Apply definition' }),
    ).toHaveCount(0);
    readback = true;
    await page
      .getByRole('button', { name: 'Check exact definition again' })
      .press('Enter');
    await expect(
      page.getByText(
        status === 409
          ? /This ID contains a different immutable definition/
          : /Master Data confirms the reviewed definition/,
      ),
    ).toBeVisible();
    expect(requests.slice(3).sort()).toEqual(['GET de', 'GET en']);
    await page
      .getByRole('link', { name: 'Open exact attribute definition' })
      .press('Enter');
    await expect(
      page.getByRole('heading', { name: /Nominal mass · Revision 1/ }),
    ).toBeVisible();
    await expect(
      page.getByText('Inclusive bounds: 0 – 9007199254740993.000001'),
    ).toHaveCount(status === 409 ? 0 : 1);
    expect(requests.filter((method) => method === 'PUT')).toHaveLength(1);
  });
}

test('changing scope discards review and a reader has no authoring action', async ({
  page,
}) => {
  const requests: string[] = [];
  await page.route(`**${owner}/**`, (route) => {
    requests.push(route.request().method());
    return route.fulfill({ status: 403 });
  });
  await signIn(page, `${attributes}/new`);
  const name = page.getByLabel('Canonical name');
  await name.fill('Thread');
  await page.getByRole('button', { name: 'Review definition' }).press('Enter');
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption({ index: 1 });
  await expect(
    page.getByText(/does not grant permission to define/),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Apply definition' }),
  ).toHaveCount(0);
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Reusable attribute definitions' })
    .click();
  await expect(
    page.getByRole('link', { name: 'Create a reusable attribute' }),
  ).toHaveCount(0);
  await scope.selectOption({ index: 0 });
  await page.getByRole('link', { name: 'Create a reusable attribute' }).click();
  await expect(name).toHaveValue('');
  expect(requests).toEqual([]);
});
