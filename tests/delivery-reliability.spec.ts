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
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const routePath = `/v2/procurement/proposals/by-plan/${plan}/purchase-orders/${order}/lines/${line}/delivery-reliability`;
const marker = { 'X-Erp4us-Delivery-Reliability-Fixture': '1' };
const action = 'Check recorded commitments';
const joinedPath = `${routePath}/receipt-timing`;
const joinedAction = 'Check commitments and receipt timing';
const timingGrants = [
  'inventory.purchase-receipt.read',
  'procurement.purchase-order.receipt-source.read',
];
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
  options: {
    fixture?: boolean;
    joined?: boolean;
    permissions?: string[];
    credential?: string;
    unrecorded?: boolean;
    direct?: boolean;
  } = {},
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
    options.permissions ?? [read],
    `/supplier-confirmations?plan=${plan}&order=${order}&line=${line}`,
    options.credential,
  );
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({
      json: {
        issuer: 'https://127.0.0.1:9443/realms/erp4us-preview',
        clientId: 'erp4us-workspace',
        deliveryReliabilityFixture: options.fixture !== false,
        purchaseReceiptTiming: options.joined === true,
      },
    }),
  );
  await openWorkspaceAccess(page);
  await expect(
    page.getByRole('button', { name: 'Sign in with Keycloak' }),
  ).toBeVisible();
  await page.goBack();
  if (options.direct) {
    await page.getByLabel('Supplier code').fill('SUP-1042');
    await page.getByLabel('Entered quantity').fill('20');
    await page.getByLabel('Proposed confirmed date').fill(date);
  } else {
    await page
      .getByLabel('How to enter the confirmation')
      .selectOption('paste');
    await page.getByRole('textbox', { name: 'Source excerpt' }).fill(source);
  }
  await page.getByRole('button', { name: 'Check', exact: true }).press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Review the supplier confirmation' }),
  ).toBeFocused();
}

const observed = '2027-03-20T14:00:00Z';
const posted = '2027-03-20T13:00:00Z';
const accepted = '2027-03-15T12:00:00Z';
const timing = {
  checkpoint: {
    tenant_id: tenant,
    organization_id: organization,
    order_id: order,
    line_id: line,
    plan_id: plan,
    purchase_order_id: order,
    purchase_line_id: line,
    sku: reliability.line.sku,
    revision: reliability.line.revision,
    unit: 'EA',
    accepted_pieces: '10',
    through_receipt_sequence: 2,
    observed_at: observed,
    completeness: 'complete',
  },
  source: 'inventory_confirmed_purchase_receipts',
  corrections: 'unsupported',
  record_completeness: 'complete',
  effective_time_completeness: 'incomplete',
  receipts: [
    {
      receipt_id: original.command_id,
      sequence: 1,
      pieces: '4',
      posted_at: posted,
      effective_accepted_at: accepted,
      effective_time_source: 'receiver_attested',
    },
    {
      receipt_id: latest.command_id,
      sequence: 2,
      pieces: '6',
      posted_at: posted,
      effective_accepted_at: null,
      effective_time_source: 'unknown',
    },
  ],
};
const joined = { commitment_evidence: reliability, receipt_timing: timing };
const joinedOptions = {
  fixture: false,
  joined: true,
  permissions: [read, ...timingGrants],
};

for (const locale of ['en', 'de'] as const) {
  test(`joined route: ${locale} posting and physical acceptance remain distinct`, async ({
    page,
  }) => {
    const calls: string[] = [];
    await page.setViewportSize({ width: 320, height: 900 });
    await page.route(`**${routePath}**`, (route) => {
      const request = route.request();
      const headers = request.headers();
      calls.push(request.method());
      expect(new URL(request.url()).pathname).toBe(joinedPath);
      expect(new URL(request.url()).search).toBe('');
      expect(headers['authorization']).toBe(
        'Bearer synthetic-confirmation-buyer',
      );
      expect(headers['x-erp4us-tenant']).toBe(tenant);
      expect(headers['x-erp4us-organization']).toBe(organization);
      expect(headers['referer']).toBeUndefined();
      expect(request.postData()).toBeNull();
      return route.fulfill({ json: joined });
    });
    await openReview(page, { ...joinedOptions, direct: locale === 'de' });
    expect(calls).toEqual([]);
    if (locale === 'de') await setWorkspaceLanguage(page, 'de');
    const section = page.getByRole('region', {
      name:
        locale === 'en'
          ? 'Supplier commitment evidence'
          : 'Belege zu Lieferzusagen',
    });
    const button = section.getByRole('button', {
      name:
        locale === 'en'
          ? joinedAction
          : 'Lieferzusagen und Wareneingangszeiten prüfen',
    });
    if (locale === 'en') {
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await expect(button).toBeFocused();
      await page.keyboard.press('Space');
    } else {
      await button.press('Enter');
    }
    await expect(button).toBeFocused();
    await expect(section.getByRole('status')).toContainText(
      locale === 'en'
        ? 'Delivery reliability: Unknown'
        : 'Lieferzuverlässigkeit: Unbekannt',
    );
    await expect(section.locator('.review-summary time')).toHaveText(
      locale === 'en'
        ? ['Mar 12, 2027', 'Mar 15, 2027', 'Mar 18, 2027']
        : ['12.03.2027', '15.03.2027', '18.03.2027'],
    );
    await expect(section.locator(`time[datetime="${observed}"]`)).toBeVisible();
    const lots = section.getByRole('listitem');
    await expect(lots).toHaveCount(2);
    await expect(lots.nth(0).locator('time[datetime]')).toHaveCount(2);
    await expect(lots.nth(0).locator('time').nth(0)).toHaveAttribute(
      'datetime',
      accepted,
    );
    await expect(lots.nth(0).locator('time').nth(1)).toHaveAttribute(
      'datetime',
      posted,
    );
    await expect(lots.nth(1)).toContainText(
      locale === 'en' ? 'Unknown' : 'Unbekannt',
    );
    await expect(lots.nth(1).locator('time')).toHaveAttribute(
      'datetime',
      posted,
    );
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
    expect(calls).toEqual(['GET']);
  });
}

for (const [label, response, notice] of [
  [
    'owner returned no authorized snapshot',
    { json: { ...joined, receipt_timing: null } },
    'Inventory supplied no verified snapshot',
  ],
  [
    'owner denied the joined read',
    { status: 403, body: 'raw-peer-error' },
    'Access denied',
  ],
  [
    'classic owner has no joined route',
    { status: 404 },
    'joined read is unavailable',
  ],
  [
    'foreign tenant',
    {
      json: {
        ...joined,
        receipt_timing: {
          ...timing,
          checkpoint: { ...timing.checkpoint, tenant_id: plan },
        },
      },
    },
    'invalid or does not match',
  ],
  [
    'foreign organization',
    {
      json: {
        ...joined,
        receipt_timing: {
          ...timing,
          checkpoint: { ...timing.checkpoint, organization_id: order },
        },
      },
    },
    'invalid or does not match',
  ],
  [
    'wrong purchase line',
    {
      json: {
        ...joined,
        receipt_timing: {
          ...timing,
          checkpoint: { ...timing.checkpoint, purchase_line_id: order },
        },
      },
    },
    'invalid or does not match',
  ],
  [
    'missing timing field',
    { json: { commitment_evidence: reliability, another: null } },
    'invalid or does not match',
  ],
  [
    'non-reconciled snapshot',
    {
      json: {
        ...joined,
        receipt_timing: { ...timing, receipts: timing.receipts.slice(0, 1) },
      },
    },
    'invalid or does not match',
  ],
  [
    'oversized body',
    { body: ' '.repeat(36 * 1024 + 1) },
    'invalid or does not match',
  ],
  [
    'revision changed',
    {
      json: {
        ...joined,
        commitment_evidence: {
          ...reliability,
          latest_confirmation: { ...latest, revision: 3 },
        },
      },
    },
    'differs from the reviewed confirmation',
  ],
] as const) {
  test(`joined route: ${label} clears previously displayed timing`, async ({
    page,
  }) => {
    let reads = 0;
    await page.route(`**${joinedPath}`, (route) =>
      route.fulfill(++reads === 1 ? { json: joined } : response),
    );
    await openReview(page, joinedOptions);
    const section = page.getByRole('region', {
      name: 'Supplier commitment evidence',
    });
    const button = section.getByRole('button', { name: joinedAction });
    await button.click();
    await expect(section.locator(`time[datetime="${observed}"]`)).toBeVisible();
    await button.click();
    await expect(section).toContainText(notice);
    await expect(section.getByRole('listitem')).toHaveCount(0);
    await expect(section).not.toContainText('raw-peer-error');
    if (label === 'owner returned no authorized snapshot')
      await expect(section).toContainText('Delivery reliability: Unknown');
  });
}

test('joined route: opt-in and both receipt grants are required', async ({
  page,
}) => {
  await page.route(`**${joinedPath}`, () => {
    throw new Error('Unexpected joined read');
  });
  for (const options of [
    { ...joinedOptions, joined: false },
    { ...joinedOptions, permissions: [read, timingGrants[0]] },
    { ...joinedOptions, permissions: [read, timingGrants[1]] },
  ]) {
    await openReview(page, options);
    await expect(page.getByRole('button', { name: joinedAction })).toHaveCount(
      0,
    );
  }
});

for (const transition of ['scope', 'session'] as const) {
  test(`joined route: changing ${transition} cancels the scoped request`, async ({
    page,
  }) => {
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(`**${joinedPath}`, async (route) => {
      await held;
      await route.fulfill({ json: joined });
    });
    const now = new Date();
    const expiry = Math.floor(now.getTime() / 1000) + 60;
    const credential =
      transition === 'session'
        ? `fixture.${Buffer.from(JSON.stringify({ exp: expiry })).toString('base64url')}.fixture`
        : undefined;
    if (credential) await page.clock.install({ time: now });
    await openReview(page, { ...joinedOptions, credential });
    const request = page.waitForRequest(`**${joinedPath}`);
    const cancelled = page.waitForEvent('requestfailed', {
      predicate: (failed) => new URL(failed.url()).pathname === joinedPath,
    });
    await page.getByRole('button', { name: joinedAction }).click();
    await request;
    try {
      if (transition === 'scope') {
        await page
          .getByLabel('Company and organization')
          .selectOption({ index: 1 });
      } else {
        await page.clock.fastForward(61_000);
      }
      await expect(
        page.getByRole('button', { name: joinedAction }),
      ).toHaveCount(0);
    } finally {
      release();
    }
    await cancelled;
    await expect(page.locator(`time[datetime="${observed}"]`)).toHaveCount(0);
  });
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
    // Recorded actors read as people, never as raw IDs.
    await expect(section).not.toContainText(requested.actor_id);
    await expect(
      section.getByText(
        locale === 'en' ? 'Another user' : 'einer anderen Person',
        { exact: true },
      ),
    ).toHaveCount(3);
    for (const commitment of [original, latest]) {
      await expect(section).not.toContainText(commitment.actor_id);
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
