import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { capture, test } from './support/ui-audit';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const other = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const plan = '00000000-0000-4000-8000-000000000100';
const order = '00000000-0000-4000-8000-000000000101';
const line = '00000000-0000-4000-8000-000000000102';
const supplier = '00000000-0000-4000-8000-000000000103';
const read = 'procurement.purchase-order.read';
const write = 'procurement.purchase-order.confirmation.write';
const orders = `/procurement/proposals/by-plan/${plan}/purchase-orders`;
const previewPath = `**/v2${orders}/confirmation-preview`;
const confirmationLine = `${orders}/${order}/lines/${line}/supplier-confirmation`;
const confirmationPath = new RegExp(`/v[12]${confirmationLine}$`);
const date = '2027-03-17';
const requested = {
  date: '2027-03-12',
  actor_id: '00000000-0000-4000-8000-000000000104',
  terms_revision: 2,
};
const source = `Supplier: SUP-1042\nPurchase order: ${order}\nLine: ${line}\nQuantity: 20 EA\nDelivery date: ${date}\n`;
const applyName = 'Confirm and apply date';
const reviewName = 'Review the supplier confirmation';

async function signIn(
  page: Page,
  permissions = [read, write],
  directPath?: string,
) {
  await page.route(`**/v1${orders}/confirmation-preview`, () => {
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
  if (directPath)
    await page.getByRole('link', { name: 'Local demo access' }).click();
  await page.getByLabel('Demo token').fill('synthetic-confirmation-buyer');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await expect(page.getByLabel('Company and organization')).toBeVisible();
  if (directPath) await page.goBack();
}

function preview(pieces = '20', proposed = date) {
  const field = (value: string, lineNumber: number) => ({
    status: 'extracted',
    value,
    source_lines: [lineNumber],
  });
  return {
    plan_id: plan,
    extracted: {
      supplier_code: field('SUP-1042', 1),
      purchase_order_id: field(order, 2),
      purchase_line_id: field(line, 3),
      proposed_pieces: field(pieces, 4),
      proposed_delivery_date: field(proposed, 5),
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

const state = (
  revision = 0,
  current: string | null = null,
  requestedDelivery: typeof requested | null = null,
) => ({
  revision,
  confirmed_delivery_date: current,
  requested_delivery: requestedDelivery,
});

const reviewResponse = (
  review = preview(),
  current_confirmation: ReturnType<typeof state> | null = state(),
) => ({ review, current_confirmation });

async function enterEvidence(page: Page, text = source) {
  await page.getByLabel('Plan ID').fill(plan);
  await page.getByRole('textbox', { name: 'Source excerpt' }).fill(text);
  await page.getByRole('button', { name: 'Preview evidence' }).press('Enter');
}

test('fixture: keyboard preview is read-only and an uncertain apply replays the exact command', async ({
  page,
}) => {
  let commandBody: string | null = null;
  let attempts = 0;
  await page.route(previewPath, async (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual({ text: source });
    await route.fulfill({ json: reviewResponse() });
  });
  await page.route(confirmationPath, async (route) => {
    const request = route.request();
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    if (request.method() === 'GET') return route.fulfill({ json: state() });
    expect(request.method()).toBe('POST');
    const { command_id } = request.postDataJSON();
    expect(command_id).toMatch(/^[a-f0-9-]{36}$/);
    expect(request.postDataJSON()).toEqual({
      command_id,
      expected_revision: 0,
      supplier_id: supplier,
      supplier_code: 'SUP-1042',
      confirmed_pieces: '20',
      confirmed_delivery_date: date,
      source_excerpt: source,
    });
    if (++attempts === 1) {
      commandBody = request.postData();
      await route.abort('failed');
      return;
    }
    expect(request.postData()).toBe(commandBody);
    await route.fulfill({
      json: {
        command_id,
        revision: 1,
        previous_confirmed_delivery_date: null,
        confirmed_delivery_date: date,
        recorded_at: '2027-01-03T10:00:00Z',
      },
    });
  });
  await signIn(page);
  await page
    .getByRole('link', { name: 'Supplier confirmation date' })
    .press('Enter');
  await enterEvidence(page);
  const review = page.getByRole('region', {
    name: 'Review the supplier confirmation',
  });
  await expect(review.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(review).toContainText('Synthetic bearings (SUP-1042)');
  await expect(review).toContainText(`Proposed confirmed date ${date}`, {
    useInnerText: true,
  });
  await expect(review).toContainText('Quantity in excerpt 20 EA', {
    useInnerText: true,
  });
  await expect(review).toContainText(`Purchase order ID ${order}`, {
    useInnerText: true,
  });
  await expect(review).toContainText(`Purchase line ID ${line}`, {
    useInnerText: true,
  });
  await expect(review).toContainText('Preview records nothing');
  await expect(review.locator('button.primary')).toHaveText(applyName);
  const details = review.getByText('Issued line details and source excerpt', {
    exact: true,
  });
  await page.keyboard.press('Tab');
  await expect(details).toBeFocused();
  await expect(details.locator('..')).not.toHaveAttribute('open');
  await page.keyboard.press('Enter');
  await expect(review).toContainText(
    `Quantity in excerpt 20 EA · Source lines: 4`,
  );
  await expect(review).toContainText('Requested delivery date Unknown', {
    useInnerText: true,
  });
  await expect(review).toContainText('Current confirmed date None recorded');
  await expect(review).toContainText('Proposed versus requested Unknown', {
    useInnerText: true,
  });
  await expect(
    review.getByText('Verified against approved purchase terms'),
  ).toHaveCount(0);
  await expect(review).toContainText('Confirmation revision 0', {
    useInnerText: true,
  });
  await expect(review.locator('pre')).toHaveJSProperty('textContent', source);
  expect(attempts).toBe(0);
  await page.keyboard.press('Enter');
  await capture(page, 'supplier-confirmation-review');
  const scan = await new AxeBuilder({ page })
    .include('main')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(scan.violations).toEqual([]);
  const apply = page.getByRole('button', { name: applyName });
  await page.keyboard.press('Tab');
  await expect(apply).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Plan ID')).toBeFocused();
  expect(attempts).toBe(0);
  await page.keyboard.press('Shift+Tab');
  await expect(apply).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toContainText(
    'The outcome is unknown',
  );
  await expect(
    page.getByRole('textbox', { name: 'Source excerpt' }),
  ).toBeDisabled();
  await page
    .getByRole('button', { name: 'Retry the same change' })
    .press('Enter');
  const result = page.getByRole('region', {
    name: 'Recorded supplier confirmation',
  });
  await expect(result).toContainText(`Recorded confirmed date ${date}`, {
    useInnerText: true,
  });
  await expect(result).toContainText('Previous confirmed date None recorded');
  await expect(result).toContainText('Confirmation revision 1', {
    useInnerText: true,
  });
  await expect(result).toContainText(`Purchase line ID: ${line}`);
  await expect(
    page.getByRole('textbox', { name: 'Source excerpt' }),
  ).toHaveValue('');
  expect(attempts).toBe(2);
  await capture(page, 'supplier-confirmation-recorded');
});

test.describe('fixture: calendar-day comparison across boundaries', () => {
  test.use({ timezoneId: 'America/New_York' });

  for (const [buyerDate, supplierDate, difference] of [
    ['2027-03-14', '2027-03-15', '1 day later'],
    ['2028-03-01', '2028-02-28', '2 days earlier'],
    ['2028-02-29', '2028-02-29', 'Same day'],
    ['2027-01-01', '2026-12-31', '1 day earlier'],
  ]) {
    test(`${buyerDate} to ${supplierDate} is ${difference}`, async ({
      page,
    }) => {
      const current = state(1, '2026-12-30', { ...requested, date: buyerDate });
      await page.route(previewPath, (route) =>
        route.fulfill({
          json: reviewResponse(preview('20', supplierDate), current),
        }),
      );
      await page.route(confirmationPath, (route) =>
        route.fulfill({ json: current }),
      );
      await signIn(page, [read], '/supplier-confirmations');
      await enterEvidence(
        page,
        source.replace(date, supplierDate).replaceAll('\n', '\r\n').trimEnd(),
      );
      const review = page.getByRole('region', { name: reviewName });
      await expect(review).toContainText(
        `Proposed versus requested ${difference}`,
        { useInnerText: true },
      );
      await expect(review).toContainText(
        `Requested delivery date ${buyerDate}`,
      );
      await expect(review).toContainText(
        `Proposed confirmed date ${supplierDate}`,
      );
      await expect(review).toContainText('Current confirmed date 2026-12-30');
    });
  }
});

for (const scenario of [
  'changed requested date',
  'invalid actor',
  'invalid terms revision',
  'invalid requested date',
  'forged excerpt date',
  'v1 response shape',
  'v2 endpoint not found',
  'partial response',
  'confirmation changed during review',
] as const) {
  test(`fixture: ${scenario} stops the review`, async ({ page }) => {
    const current = state(0, null, requested);
    const reviewed =
      scenario === 'forged excerpt date'
        ? preview('20', '2027-03-18')
        : preview();
    await page.route(previewPath, (route) =>
      route.fulfill({ json: reviewResponse(reviewed, current) }),
    );
    await page.route(confirmationPath, (route) => {
      expect(route.request().method()).toBe('GET');
      switch (scenario) {
        case 'changed requested date':
          return route.fulfill({
            json: state(0, null, { ...requested, date: '2027-03-13' }),
          });
        case 'invalid actor':
          return route.fulfill({
            json: state(0, null, { ...requested, actor_id: 'invalid' }),
          });
        case 'invalid terms revision':
          return route.fulfill({
            json: state(0, null, { ...requested, terms_revision: 0 }),
          });
        case 'invalid requested date':
          return route.fulfill({
            json: state(0, null, { ...requested, date: '2027-02-29' }),
          });
        case 'v1 response shape':
          return route.fulfill({
            json: {
              revision: 0,
              confirmed_delivery_date: null,
              requested_delivery_date: null,
            },
          });
        case 'v2 endpoint not found':
          return route.fulfill({ status: 404 });
        case 'partial response':
          return route.fulfill({ status: 206, json: current });
        case 'confirmation changed during review':
          return route.fulfill({ json: state(1, date, requested) });
        case 'forged excerpt date':
          throw new Error('Invalid preview must stop before the read');
      }
    });
    await signIn(page, [read, write], '/supplier-confirmations');
    await enterEvidence(page);
    const message =
      scenario === 'v2 endpoint not found'
        ? 'The issued purchase evidence was not found'
        : scenario === 'confirmation changed during review'
          ? 'The reviewed change conflicts'
          : 'Procurement returned invalid or inconsistent evidence';
    await expect(page.getByRole('status')).toContainText(message);
    await expect(page.getByRole('region', { name: reviewName })).toHaveCount(0);
    await expect(page.getByRole('button', { name: applyName })).toHaveCount(0);
  });
}

test('fixture: conflict requires a new read, review and command', async ({
  page,
}) => {
  let reads = 0;
  let firstId: string | null = null;
  const currentDate = '2027-03-16';
  await page.route(previewPath, (route) =>
    route.fulfill({
      json: reviewResponse(
        preview(),
        reads === 0 ? state() : state(1, currentDate),
      ),
    }),
  );
  await page.route(confirmationPath, async (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({
        json: ++reads === 1 ? state() : state(1, currentDate),
      });
    }
    const { command_id, expected_revision } = route.request().postDataJSON();
    if (!firstId) {
      expect(expected_revision).toBe(0);
      firstId = command_id;
      return route.fulfill({ status: 409 });
    }
    expect(command_id).not.toBe(firstId);
    expect(expected_revision).toBe(1);
    await route.fulfill({
      status: 201,
      json: {
        command_id,
        revision: 2,
        previous_confirmed_delivery_date: currentDate,
        confirmed_delivery_date: date,
        recorded_at: '2027-01-03T10:00:00Z',
      },
    });
  });
  await signIn(page, [read, write], `/supplier-confirmations?plan=${plan}`);
  await expect(page.getByLabel('Plan ID')).toHaveValue(plan);
  await enterEvidence(page);
  await page.getByRole('button', { name: applyName }).click();
  await expect(page.getByRole('status')).toContainText(
    'The reviewed change conflicts',
  );
  await expect(page.getByRole('button', { name: applyName })).toHaveCount(0);
  expect(reads).toBe(1);
  await page.getByRole('button', { name: 'Reload and review again' }).click();
  await expect(
    page.getByRole('region', { name: 'Review the supplier confirmation' }),
  ).toContainText(`Current confirmed date ${currentDate}`);
  expect(reads).toBe(2);
  await page.getByRole('button', { name: applyName }).click();
  await expect(
    page.getByRole('region', { name: 'Recorded supplier confirmation' }),
  ).toContainText(`Previous confirmed date ${currentDate}`);
});

test('fixture: direct entry and paste review the same facts before an explicit apply', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const pasted = source.replace('Supplier:', '  Supplier:');
  const previewInputs: string[] = [];
  const current = state(1, '2027-03-15', requested);
  let writes = 0;
  await page.route(previewPath, (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().headers()['x-erp4us-organization']).toBe(
      organization,
    );
    previewInputs.push(route.request().postDataJSON().text);
    return route.fulfill({ json: reviewResponse(preview(), current) });
  });
  await page.route(confirmationPath, (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({ json: current });
    writes++;
    expect(route.request().method()).toBe('POST');
    const { command_id } = route.request().postDataJSON();
    expect(route.request().postDataJSON()).toEqual({
      command_id,
      expected_revision: 1,
      supplier_id: supplier,
      supplier_code: 'SUP-1042',
      confirmed_pieces: '20',
      confirmed_delivery_date: date,
      source_excerpt: source,
    });
    return route.fulfill({
      json: {
        command_id,
        revision: 2,
        previous_confirmed_delivery_date: current.confirmed_delivery_date,
        confirmed_delivery_date: date,
        recorded_at: '2027-01-03T10:00:00Z',
      },
    });
  });
  await signIn(page, [read, write], `/supplier-confirmations?plan=${plan}`);
  await enterEvidence(page, pasted);
  const review = page.getByRole('region', {
    name: 'Review the supplier confirmation',
  });
  const previewButton = page.getByRole('button', { name: 'Preview evidence' });
  const apply = page.getByRole('button', { name: applyName });
  await expect(apply).toBeEnabled();
  await expect(review).toContainText('Source: Pasted excerpt');
  await review.locator('summary').press('Enter');
  await expect(review.locator('pre')).toHaveJSProperty('textContent', pasted);
  await expect(
    review.getByText('Verified against approved purchase terms'),
  ).toBeVisible();
  await expect(review).toContainText('Terms revision of the request 2', {
    useInnerText: true,
  });
  await expect(
    review.getByText(requested.actor_id, { exact: true }),
  ).toBeVisible();
  expect(await page.locator('html').evaluate((html) => html.scrollWidth)).toBe(
    320,
  );
  const reviewedValues = await review
    .locator('.review-summary, .confirmation-references')
    .getByRole('definition')
    .allInnerTexts();
  expect(reviewedValues).toEqual([
    requested.date,
    current.confirmed_delivery_date,
    date,
    '5 days later',
    '20 EA',
    '20 EA',
    order,
    line,
  ]);
  expect(writes).toBe(0);

  const mode = page.getByLabel('How to enter the confirmation');
  await mode.selectOption('direct');
  await expect(apply).toHaveCount(0);
  await mode.press('Tab');
  const supplierCode = page.getByLabel('Supplier code');
  await expect(supplierCode).toBeFocused();
  await supplierCode.fill('SUP-1042');
  await page.getByLabel('Purchase order ID').fill(order);
  await page.getByLabel('Purchase line ID').fill(line);
  const quantity = page.getByLabel('Entered quantity');
  await quantity.fill('20.5');
  await page.getByLabel('Proposed confirmed date').fill(date);
  await previewButton.press('Enter');
  await expect(quantity).toBeFocused();
  await expect(quantity).toHaveAttribute('aria-invalid', 'true');
  expect(previewInputs).toEqual([pasted]);
  expect(writes).toBe(0);

  await quantity.fill('20');
  await mode.selectOption('paste');
  await expect(page.getByLabel('Source excerpt')).toHaveValue(pasted);
  await mode.selectOption('direct');
  await previewButton.press('Enter');
  await expect(review.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(review).toContainText('Source: User-entered details');
  await expect(review).toContainText('identity has not been verified');
  await expect(review).toContainText('Synthetic bearings (SUP-1042)');
  expect(
    await review
      .locator('.review-summary, .confirmation-references')
      .getByRole('definition')
      .allInnerTexts(),
  ).toEqual(reviewedValues);
  await page.keyboard.press('Tab');
  await expect(review.locator('summary')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(
    review.getByText('Evidence generated from your entries'),
  ).toBeVisible();
  await expect(review.locator('pre')).toHaveJSProperty('textContent', source);
  expect(previewInputs).toEqual([pasted, source]);
  expect(writes).toBe(0);
  await page.keyboard.press('Tab');
  await expect(apply).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('region', { name: 'Recorded supplier confirmation' }),
  ).toContainText(`Recorded confirmed date ${date}`, { useInnerText: true });
  expect(writes).toBe(1);
});

test('fixture: German direct fields fit a narrow viewport and clear on scope change', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  const current = state(0, null, requested);
  await page.route(previewPath, (route) =>
    route.fulfill({ json: reviewResponse(preview(), current) }),
  );
  await page.route(confirmationPath, (route) => {
    expect(route.request().method()).toBe('GET');
    return route.fulfill({ json: current });
  });
  await signIn(page, [read, write], `/supplier-confirmations?plan=${plan}`);
  await page.getByLabel('Language').selectOption('de');
  const mode = page.getByLabel('Art der Erfassung');
  await mode.selectOption('direct');
  const supplierCode = page.getByLabel('Lieferantencode');
  await supplierCode.fill('SUP-1042');
  await page.getByLabel('Bestell-ID').fill(order);
  await page.getByLabel('Positions-ID').fill(line);
  await page.getByLabel('Eingegebene Menge').fill('20');
  await page.getByLabel('Vorgeschlagener bestätigter Liefertermin').fill(date);
  await page
    .getByRole('button', { name: 'Belegvorschau anzeigen' })
    .press('Enter');
  const review = page.getByRole('region', { name: 'Lieferbestätigung prüfen' });
  await expect(review.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(review).toContainText('Quelle: Manuell erfasste Angaben');
  await expect(review).toContainText('5 Tage später');
  await page.keyboard.press('Tab');
  await expect(review.locator('summary')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(review).toContainText(
    'Anhand der genehmigten Einkaufsbedingungen geprüft',
  );
  expect(await page.locator('html').evaluate((html) => html.scrollWidth)).toBe(
    320,
  );
  const scan = await new AxeBuilder({ page })
    .include('main')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(scan.violations).toEqual([]);
  await page.getByLabel('Mandant und Organisation').selectOption({ index: 1 });
  await expect(page.getByLabel('Plan-ID')).toHaveValue('');
  await expect(review).toHaveCount(0);
  await expect(mode).toHaveValue('paste');
  await mode.selectOption('direct');
  await expect(supplierCode).toHaveValue('');
  await expect(page.getByLabel('Eingegebene Menge')).toHaveValue('');
});

test('fixture: a denied write clears the approval even when the session advertised the grant', async ({
  page,
}) => {
  let writes = 0;
  await page.route(previewPath, (route) =>
    route.fulfill({ json: reviewResponse() }),
  );
  await page.route(confirmationPath, (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({ json: state() });
    writes++;
    return route.fulfill({ status: 403 });
  });
  await signIn(page);
  await page.getByRole('link', { name: 'Supplier confirmation date' }).click();
  await enterEvidence(page);
  await page.getByRole('button', { name: applyName }).click();
  await expect(page.getByRole('status')).toContainText(
    'Access denied for this action',
  );
  await expect(page.getByRole('button', { name: applyName })).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Recorded supplier confirmation' }),
  ).toHaveCount(0);
  expect(writes).toBe(1);
});

for (const scenario of [
  'read-only',
  'mismatch',
  'ambiguous',
  'invalid date',
  'unmatched',
  'server denial',
  'owner unavailable',
] as const) {
  test(`fixture: ${scenario} cannot apply a date`, async ({ page }) => {
    const ambiguous = scenario === 'ambiguous';
    const mismatch = scenario === 'mismatch';
    const invalid = scenario === 'invalid date';
    const unmatched = scenario === 'unmatched';
    const confirmationRequests: string[] = [];
    const text = ambiguous
      ? `${source}Line: ${line}`
      : mismatch
        ? source.replace('20 EA', '21 EA')
        : invalid
          ? source.replace(date, '2027-02-30')
          : source;
    const response = preview(mismatch ? '21' : '20');
    await page.route(previewPath, (route) => {
      expect(route.request().method()).toBe('POST');
      if (ambiguous) {
        return route.fulfill({
          json: {
            current_confirmation: null,
            review: {
              ...response,
              extracted: {
                ...response.extracted,
                purchase_line_id: {
                  status: 'ambiguous',
                  value: null,
                  source_lines: [3, 6],
                },
              },
              resolution: { status: 'incomplete_references' },
            },
          },
        });
      }
      if (invalid) {
        return route.fulfill({
          json: {
            current_confirmation: state(0, null, requested),
            review: {
              ...response,
              extracted: {
                ...response.extracted,
                proposed_delivery_date: {
                  status: 'invalid',
                  value: null,
                  source_lines: [5],
                },
              },
            },
          },
        });
      }
      return route.fulfill({
        json: unmatched
          ? {
              review: { ...response, resolution: { status: 'no_match' } },
              current_confirmation: null,
            }
          : reviewResponse(response),
      });
    });
    await page.route(confirmationPath, async (route) => {
      confirmationRequests.push(route.request().method());
      expect(route.request().method()).toBe('GET');
      if (scenario === 'server denial') return route.fulfill({ status: 403 });
      if (scenario === 'owner unavailable')
        return route.fulfill({ status: 503 });
      return route.fulfill({
        json: invalid ? state(0, null, requested) : state(),
      });
    });
    await signIn(
      page,
      scenario === 'read-only' ? [read] : [read, write],
      '/supplier-confirmations',
    );
    await enterEvidence(page, text);
    const messages = {
      'read-only': 'you do not have permission to apply the date',
      mismatch: 'the confirmed quantity differs',
      ambiguous: 'Ambiguous · Source lines: 3, 6',
      'invalid date': 'Proposed confirmed date Unknown (Invalid)',
      unmatched: 'no issued purchase line matches',
      'server denial': 'Access denied for this action',
      'owner unavailable': 'Procurement could not complete the review',
    };
    const review = page.getByRole('region', {
      name: 'Review the supplier confirmation',
    });
    if (scenario === 'server denial' || scenario === 'owner unavailable') {
      await expect(page.getByRole('status')).toContainText(messages[scenario]);
    } else {
      await expect(review).toContainText(messages[scenario], {
        useInnerText: true,
      });
      await expect(review.getByRole('heading', { level: 2 })).toBeFocused();
      await expect(review.locator('details')).not.toHaveAttribute('open');
    }
    if (scenario === 'server denial' || scenario === 'owner unavailable')
      await expect(review).toHaveCount(0);
    if (invalid) {
      await expect(review).toContainText('Proposed versus requested Unknown', {
        useInnerText: true,
      });
    }
    if (mismatch) {
      await expect(review).toContainText('Quantity in excerpt 21 EA', {
        useInnerText: true,
      });
      await expect(review).toContainText('Ordered quantity 20 EA', {
        useInnerText: true,
      });
    }
    await expect(page.getByRole('button', { name: applyName })).toHaveCount(0);
    await expect(
      page.getByRole('region', { name: 'Recorded supplier confirmation' }),
    ).toHaveCount(0);
    if (scenario === 'read-only') {
      await page.setViewportSize({ width: 320, height: 844 });
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.getByLabel('Language').selectOption('de');
      const germanReview = page.getByRole('region', {
        name: 'Lieferbestätigung prüfen',
      });
      await expect(germanReview).toContainText('Menge laut Auszug 20 EA', {
        useInnerText: true,
      });
      await expect(germanReview).toContainText('Du hast keine Berechtigung');
      await expect(
        page.getByRole('button', {
          name: 'Liefertermin bestätigen und übernehmen',
        }),
      ).toHaveCount(0);
      expect(
        await page.locator('html').evaluate((html) => html.scrollWidth),
      ).toBe(320);
      const scan = await new AxeBuilder({ page })
        .include('main')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(scan.violations).toEqual([]);
      await page
        .getByLabel('Mandant und Organisation')
        .selectOption({ index: 1 });
      await expect(
        page.getByRole('textbox', { name: 'Quellauszug' }),
      ).toHaveValue('');
      await expect(germanReview).toHaveCount(0);
    }
    expect(confirmationRequests).toEqual(ambiguous || unmatched ? [] : ['GET']);
  });
}

test('fixture: a pending issued-line read cannot publish a review after scope changes', async ({
  page,
}) => {
  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let markStarted = () => {};
  const started = new Promise<void>((resolve) => {
    markStarted = resolve;
  });
  await page.route(previewPath, (route) =>
    route.fulfill({ json: reviewResponse() }),
  );
  await page.route(confirmationPath, async (route) => {
    expect(route.request().method()).toBe('GET');
    markStarted();
    await pending;
    await route.fulfill({ json: state() });
  });
  await signIn(page, [read, write], '/supplier-confirmations');
  const apply = page.getByRole('button', { name: applyName });
  try {
    await enterEvidence(page);
    await started;
    await expect(page.getByRole('status')).toContainText(
      'Checking the issued line',
    );
    await expect(apply).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Preview evidence' }),
    ).toBeDisabled();
    await page
      .getByLabel('Company and organization')
      .selectOption({ index: 1 });
    await expect(page.getByRole('status')).toContainText(
      'The access context changed',
    );
  } finally {
    release();
  }
  await expect(apply).toHaveCount(0);
  await expect(page.getByRole('region', { name: reviewName })).toHaveCount(0);
});
