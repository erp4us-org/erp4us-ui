import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  confirmationPath,
  date,
  line,
  order,
  organization,
  plan,
  preview,
  previewPath,
  read,
  requested,
  reviewResponse,
  signIn,
  source,
  state,
  tenant,
} from './support/supplier-confirmation-fixture';
import { setWorkspaceLanguage } from './support/workspace-preferences';

const routePath = `/v2/procurement/proposals/by-plan/${plan}/purchase-orders/${order}/lines/${line}/delivery-reliability`;
const marker = { 'X-Erp4us-Delivery-Reliability-Fixture': '1' };
const action = 'Check recorded commitments';
const original = {
  revision: 1,
  confirmed_delivery_date: '2027-03-15',
  recorded_at: '2027-01-03T10:00:00.123Z',
  actor_id: '00000000-0000-4000-8000-000000000105',
  command_id: '00000000-0000-4000-8000-000000000106',
};
const latest = {
  revision: 2,
  confirmed_delivery_date: '2027-03-18',
  recorded_at: '2027-01-04T10:00:00Z',
  actor_id: '00000000-0000-4000-8000-000000000107',
  command_id: '00000000-0000-4000-8000-000000000108',
};
const reliability = {
  plan_id: plan,
  batch_id: '00000000-0000-4000-8000-000000000109',
  line: preview().resolution.line,
  requested_delivery: requested,
  original_confirmation: original,
  latest_confirmation: latest,
  assessment_version: 1,
  status: 'unknown',
  unavailable_sources: [
    'accepted_receipt_timeline_at_cutoff',
    'business_date_cutoff',
  ],
};

async function openReview(
  page: Page,
  options: { fixture?: boolean; unrecorded?: boolean; direct?: boolean } = {},
) {
  // Sign in with the existing synthetic session before loading the optional
  // configuration, which replaces the token form with the Keycloak entry.
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  const current = options.unrecorded
    ? state()
    : state(latest.revision, latest.confirmed_delivery_date, requested);
  await page.route(previewPath, (route) =>
    route.fulfill({ json: reviewResponse(preview(), current) }),
  );
  await page.route(confirmationPath, (route) => {
    expect(route.request().method()).toBe('GET');
    return route.fulfill({ json: current });
  });
  await signIn(
    page,
    [read],
    options.direct
      ? `/supplier-confirmations?plan=${plan}&order=${order}&line=${line}`
      : '/supplier-confirmations',
  );
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({
      json: {
        issuer: 'https://127.0.0.1:9443/realms/erp4us-preview',
        clientId: 'erp4us-workspace',
        deliveryReliabilityFixture: options.fixture !== false,
      },
    }),
  );
  await page.getByRole('link', { name: 'Local demo access' }).click();
  await expect(
    page.getByRole('button', { name: 'Sign in with Keycloak' }),
  ).toBeVisible();
  await page.goBack();
  if (options.direct) {
    await expect(page.getByLabel('Purchase line ID')).toHaveValue(line);
    await page.getByLabel('Supplier code').fill('SUP-1042');
    await page.getByLabel('Entered quantity').fill('20');
    await page.getByLabel('Proposed confirmed date').fill(date);
  } else {
    await page.getByLabel('Plan ID').fill(plan);
    await page.getByRole('textbox', { name: 'Source excerpt' }).fill(source);
  }
  await page.getByRole('button', { name: 'Preview evidence' }).press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Review the supplier confirmation' }),
  ).toBeFocused();
}

for (const locale of ['en', 'de'] as const) {
  test(`fixture: ${locale} commitment evidence preserves all three dates and provenance`, async ({
    page,
  }) => {
    const methods: string[] = [];
    await page.setViewportSize({ width: 320, height: 900 });
    await page.route(`**${routePath}`, (route) => {
      const request = route.request();
      const headers = request.headers();
      methods.push(request.method());
      if (request.method() === 'HEAD') {
        for (const header of [
          'authorization',
          'cookie',
          'referer',
          'x-erp4us-tenant',
          'x-erp4us-organization',
        ])
          expect(headers[header]).toBeUndefined();
        return route.fulfill({ status: 204, headers: marker });
      }
      expect(request.method()).toBe('GET');
      expect(headers['authorization']).toBe(
        'Bearer synthetic-confirmation-buyer',
      );
      expect(headers['x-erp4us-tenant']).toBe(tenant);
      expect(headers['x-erp4us-organization']).toBe(organization);
      expect(request.postData()).toBeNull();
      return route.fulfill({ json: reliability, headers: marker });
    });

    await openReview(page, { direct: locale === 'de' });
    expect(methods).toEqual([]);
    if (locale === 'de') await setWorkspaceLanguage(page, 'de');
    const section = page.getByRole('region', {
      name:
        locale === 'en'
          ? 'Supplier commitment evidence'
          : 'Belege zu Lieferzusagen',
    });
    const readButton = section.getByRole('button', {
      name: locale === 'en' ? action : 'Erfasste Lieferzusagen prüfen',
    });
    if (locale === 'en') {
      await page.keyboard.press('Tab'); // Existing issued line details.
      await page.keyboard.press('Tab');
      await expect(readButton).toBeFocused();
      await page.keyboard.press('Space');
    } else {
      await readButton.press('Enter');
    }
    await expect(
      section.getByRole('status').filter({
        hasText:
          locale === 'en'
            ? 'Delivery reliability: Unknown'
            : 'Lieferzuverlässigkeit: Unbekannt',
      }),
    ).toBeVisible();
    await expect(section).toContainText(
      locale === 'en'
        ? 'timeline of accepted receipts through the cutoff'
        : 'zeitliche Verlauf der angenommenen Wareneingänge bis zum Stichtag',
    );
    await expect(section).toContainText(
      locale === 'en' ? 'business-day cutoff' : 'Stichtagsregel samt Zeitzone',
    );
    await expect(section).toContainText(
      locale === 'en'
        ? 'Synthetic browser fixture'
        : 'Synthetische Browser-Testdaten',
    );
    await expect(section.locator('.review-summary time')).toHaveText(
      locale === 'en'
        ? ['Mar 12, 2027', 'Mar 15, 2027', 'Mar 18, 2027']
        : ['12.03.2027', '15.03.2027', '18.03.2027'],
    );
    await expect(readButton).toBeFocused();
    const provenance = section.locator('summary');
    await page.keyboard.press('Tab');
    await expect(provenance).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(section).toContainText(requested.actor_id);
    for (const commitment of [original, latest]) {
      await expect(
        section.getByText(commitment.actor_id, { exact: true }),
      ).toBeVisible();
      await expect(
        section.getByText(commitment.command_id, { exact: true }),
      ).toBeVisible();
      await expect(
        section.locator(`time[datetime="${commitment.recorded_at}"]`),
      ).toBeVisible();
    }
    expect(
      await page.locator('html').evaluate((html) => html.scrollWidth),
    ).toBe(320);
    expect(
      (
        await new AxeBuilder({ page })
          .include('main')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(methods).toEqual(['HEAD', 'GET']);
  });
}

test('fixture: an explicitly unrecorded request and both commitments remain unknown', async ({
  page,
}) => {
  await page.route(`**${routePath}`, (route) =>
    route.request().method() === 'HEAD'
      ? route.fulfill({ status: 204, headers: marker })
      : route.fulfill({
          headers: marker,
          json: {
            ...reliability,
            requested_delivery: null,
            original_confirmation: null,
            latest_confirmation: null,
          },
        }),
  );
  await openReview(page, { unrecorded: true });
  await page.getByRole('button', { name: action }).click();
  const section = page.getByRole('region', {
    name: 'Supplier commitment evidence',
  });
  await expect(section).toContainText('Delivery reliability: Unknown');
  await expect(section).toContainText('Original buyer request Unknown');
  await expect(section.getByText('None recorded')).toHaveCount(2);
  await expect(section.locator('time')).toHaveCount(0);
});

for (const [scenario, response, notice] of [
  ['owner denial', { status: 403 }, 'Access denied'],
  [
    'line outside selected scope',
    { status: 404 },
    'not found in the selected organization',
  ],
  [
    'wrong response line',
    {
      json: {
        ...reliability,
        line: { ...reliability.line, purchase_line_id: order },
      },
    },
    'invalid or does not match',
  ],
  [
    'wrong plan',
    { json: { ...reliability, plan_id: order } },
    'invalid or does not match',
  ],
  [
    'unexpected scope field',
    { json: { ...reliability, organization_id: order } },
    'invalid or does not match',
  ],
  [
    'malformed provenance',
    {
      json: {
        ...reliability,
        original_confirmation: {
          ...original,
          recorded_at: '2027-02-30T10:00:00Z',
        },
      },
    },
    'invalid or does not match',
  ],
  [
    'missing original commitment with a recorded latest commitment',
    { json: { ...reliability, original_confirmation: null } },
    'invalid or does not match',
  ],
  [
    'changed request provenance',
    {
      json: {
        ...reliability,
        requested_delivery: { ...requested, terms_revision: 3 },
      },
    },
    'invalid or does not match',
  ],
  [
    'unsupported assessment',
    { json: { ...reliability, assessment_version: 2 } },
    'invalid or does not match',
  ],
  [
    'changed revision with identical date',
    {
      json: { ...reliability, latest_confirmation: { ...latest, revision: 3 } },
    },
    'differs from the reviewed confirmation',
  ],
  [
    'changed date with identical revision',
    {
      json: {
        ...reliability,
        latest_confirmation: {
          ...latest,
          confirmed_delivery_date: original.confirmed_delivery_date,
        },
      },
    },
    'differs from the reviewed confirmation',
  ],
  [
    'partial response',
    { status: 206, json: reliability },
    'invalid or does not match',
  ],
  ['unmarked response', { json: reliability }, 'fixture is unavailable'],
] as const) {
  test(`fixture: ${scenario} clears previous commitment evidence`, async ({
    page,
  }) => {
    let reads = 0;
    await page.route(`**${routePath}`, (route) => {
      if (route.request().method() === 'HEAD')
        return route.fulfill({ status: 204, headers: marker });
      if (++reads === 1)
        return route.fulfill({ json: reliability, headers: marker });
      return route.fulfill(
        scenario === 'unmarked response'
          ? response
          : { ...response, headers: marker },
      );
    });
    await openReview(page);
    const section = page.getByRole('region', {
      name: 'Supplier commitment evidence',
    });
    const button = section.getByRole('button', { name: action });
    await button.click();
    await expect(section).toContainText('Delivery reliability: Unknown');
    await button.click();
    await expect(section.getByRole('status')).toContainText(notice);
    await expect(section.locator('time')).toHaveCount(0);
    await expect(section).not.toContainText('Delivery reliability: Unknown');
  });
}

test('fixture: alpha has no action or route call; an unmarked HEAD does not permit a scoped GET', async ({
  page,
}) => {
  const methods: string[] = [];
  await page.route(`**${routePath}`, (route) => {
    methods.push(route.request().method());
    return route.fulfill({ status: 204 });
  });
  await openReview(page, { fixture: false });
  await expect(page.getByRole('button', { name: action })).toHaveCount(0);
  expect(methods).toEqual([]);
  await openReview(page);
  await page.getByRole('button', { name: action }).click();
  await expect(
    page
      .getByRole('region', { name: 'Supplier commitment evidence' })
      .getByRole('status'),
  ).toContainText('fixture is unavailable');
  expect(methods).toEqual(['HEAD']);
});

test('fixture: changing organization during the probe discards the review and prevents the GET', async ({
  page,
}) => {
  const methods: string[] = [];
  let releaseProbe: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    releaseProbe = resolve;
  });
  await page.route(`**${routePath}`, async (route) => {
    methods.push(route.request().method());
    await held;
    await route.fulfill({ status: 204, headers: marker });
  });
  await openReview(page);
  const pending = page.waitForRequest(`**${routePath}`);
  const cancelled = page.waitForEvent('requestfailed', {
    predicate: (request) => new URL(request.url()).pathname === routePath,
  });
  await page.getByRole('button', { name: action }).click();
  await pending;
  try {
    await page
      .getByLabel('Company and organization')
      .selectOption({ index: 1 });
    await expect(
      page.getByRole('heading', { name: 'Review the supplier confirmation' }),
    ).toHaveCount(0);
  } finally {
    releaseProbe();
  }
  await cancelled;
  await expect(page.getByRole('button', { name: action })).toHaveCount(0);
  expect(methods).toEqual(['HEAD']);
});
