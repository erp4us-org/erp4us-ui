import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import fixture from './fixtures/capacity-v1.json';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  openWorkspaceConversation,
  setWorkspaceLanguage,
  workspaceConversation,
} from './support/workspace-preferences';

const tenant = 'ca9a0001-0000-4000-8000-000000000107';
const organization = 'ca9a0002-0000-4000-8000-000000000107';
const foreign = 'ca9a0003-0000-4000-8000-000000000107';
const fixturePath = '**/fixtures/capacity-v1.json';
const englishAction = 'Explain capacity conflicts (synthetic)';

async function connectWorkspace(
  page: Page,
  capacityFixture = true,
  token = 'synthetic-capacity-planner',
) {
  await page.route(/\/v[0-9]+\//, (route) => {
    expect(new URL(route.request().url()).pathname).toBe('/v1/session');
    expect(route.request().method()).toBe('GET');
    return route.fulfill({
      json: {
        grants: [
          { tenant_id: tenant, organization_id: organization, permissions: [] },
          { tenant_id: tenant, organization_id: foreign, permissions: [] },
          {
            tenant_id: foreign,
            organization_id: organization,
            permissions: [],
          },
        ],
      },
    });
  });
  await connectStockReader(page, token, undefined, {
    capacityFixture,
  });
  await page.waitForURL(/\/$/);
}

async function openWorkspace(
  page: Page,
  capacityFixture = true,
  token?: string,
) {
  await connectWorkspace(page, capacityFixture, token);
  await openWorkspaceConversation(page);
}

async function offerFixture(page: Page) {
  const reads: string[] = [];
  await page.route(fixturePath, async (route) => {
    const request = route.request();
    expect(request.method()).toBe('GET');
    expect(request.postData()).toBeNull();
    const headers = await request.allHeaders();
    for (const header of [
      'authorization',
      'cookie',
      'referer',
      'x-erp4us-tenant',
      'x-erp4us-organization',
    ])
      expect(headers[header]).toBeUndefined();
    reads.push(new URL(request.url()).pathname);
    await route.fulfill({ json: fixture });
  });
  return reads;
}

for (const locale of ['en', 'de'] as const) {
  test(`fixture: ${locale} explains the pinned windows using keyboard at 320px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    const reads = await offerFixture(page);
    await connectWorkspace(page);
    if (locale === 'de') await setWorkspaceLanguage(page, 'de');
    const english = locale === 'en';
    const action = page.getByRole('button', {
      name: english
        ? englishAction
        : 'Kapazitätskonflikte erklären (synthetisch)',
    });
    await page
      .getByRole('button', {
        name: english ? 'Continue' : 'Weiter',
        exact: true,
      })
      .focus();
    await page.keyboard.press('Tab');
    const toggle = workspaceConversation(page);
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(action).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(
      page.getByRole('button', {
        name: english ? 'Close' : 'Schließen',
        exact: true,
      }),
    ).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(action).toBeFocused();
    expect(reads).toEqual([]);
    await page.keyboard.press('Enter');
    await expect(action).toHaveAttribute('aria-expanded', 'true');

    const proof = page.locator('#capacity-proof');
    await expect(proof.getByRole('status')).toContainText(
      english
        ? 'Synthetic capacity explanation ready'
        : 'Synthetische Kapazitätserklärung liegt vor',
    );
    expect(reads).toEqual(['/fixtures/capacity-v1.json']);
    await expect(proof.locator('time')).toHaveAttribute(
      'datetime',
      fixture.as_of,
    );
    await expect(
      proof.getByText(fixture.backend_revision, { exact: true }),
    ).toBeVisible();
    const build = proof.getByRole('region', { name: /build-Y/ });
    const requestedLabel = english
      ? 'Requested window'
      : 'Angefragtes Zeitfenster';
    const suggestedLabel = english
      ? 'Suggested window · not booked'
      : 'Vorgeschlagenes Zeitfenster · nicht gebucht';
    const requested = build.getByRole('region', { name: requestedLabel });
    await expect(requested).toContainText(/11:00.*13:00.*UTC/);
    const blockers = requested.getByRole('listitem');
    await expect(blockers).toHaveCount(2);
    for (const [index, resource] of ['technician-T1', 'bench-A'].entries()) {
      const blocker = blockers.nth(index);
      await expect(blocker).toContainText(resource);
      await expect(blocker).toContainText(
        english ? 'Committed assignment' : 'Verbindliche Belegung',
      );
      await expect(blocker).toContainText(/build-X.*10:00.*12:00.*UTC/);
    }

    const swap = build.getByRole('region', {
      name: english
        ? 'Same window with another bench'
        : 'Gleiches Zeitfenster mit anderem Prüfstand',
    });
    await expect(swap).toContainText(/11:00.*13:00.*UTC/);
    await expect(
      swap.getByRole('listitem').filter({ hasText: 'bench-B' }),
    ).toContainText(english ? 'Bench downtime' : 'Prüfstand außer Betrieb');
    await expect(
      swap.getByRole('listitem').filter({ hasText: 'technician-T1' }),
    ).toContainText('build-X');

    const suggested = build.getByRole('region', { name: suggestedLabel });
    await expect(suggested).toContainText(/13:00.*15:00.*UTC/);
    await expect(suggested).toContainText('bench-B');
    await expect(suggested).toContainText('technician-T1');
    const unknown = build.getByRole('region', {
      name: english
        ? 'Same candidate with missing evidence'
        : 'Gleiches Alternativfenster mit fehlendem Nachweis',
    });
    await expect(unknown).toContainText(/13:00.*15:00.*UTC/);
    await expect(unknown).toContainText(
      english
        ? 'Availability unknown · no suggestion'
        : 'Verfügbarkeit unbekannt · kein Vorschlag',
    );
    await expect(unknown.getByRole('listitem')).toContainText(
      english
        ? 'Required qualification: Evidence missing'
        : 'Benötigte Qualifikation: Nachweis fehlt',
    );
    await expect(
      unknown.getByRole('heading', { name: suggestedLabel }),
    ).toHaveCount(0);

    const service = proof.getByRole('region', { name: /project-Y/ });
    await expect(
      service.getByRole('region', { name: requestedLabel }),
    ).toContainText(/project-X.*10:00.*12:00.*UTC/);
    await expect(
      service.getByRole('region', { name: suggestedLabel }),
    ).toContainText(/12:00.*14:00.*UTC/);
    await expect(service.getByText(/bench-[AB]/)).toHaveCount(0);

    const sources = requested.locator('summary');
    await page.keyboard.press('Tab');
    await expect(sources).toBeFocused();
    await page.keyboard.press('Space');
    await expect(requested.locator('details')).toHaveAttribute('open', '');
    await expect(
      requested.getByText('operation-Y', { exact: true }),
    ).toBeVisible();
    await expect(
      requested.getByText('bench-A/exclusive capacity', { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    const audit = await new AxeBuilder({ page })
      .include('erp-capacity-proof')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(audit.violations).toEqual([]);
  });
}

test('fixture: the action is off by default even in the matching verified scope', async ({
  page,
}) => {
  const reads = await offerFixture(page);
  await openWorkspace(page, false);
  await expect(page.getByRole('button', { name: englishAction })).toHaveCount(
    0,
  );
  expect(reads).toEqual([]);
});

test('fixture: expiring the verified session clears evidence and prevents another read', async ({
  page,
}) => {
  const reads = await offerFixture(page);
  const now = new Date('2030-01-15T09:00:00Z');
  await page.clock.install({ time: now });
  const claims = Buffer.from(
    JSON.stringify({ exp: now.valueOf() / 1000 + 60 }),
  ).toString('base64url');
  await openWorkspace(page, true, `fixture.${claims}.unsigned`);
  const action = page.getByRole('button', { name: englishAction });
  const proof = page.locator('#capacity-proof');
  await action.press('Enter');
  await expect(proof.getByRole('region', { name: /build-Y/ })).toBeVisible();
  await page.clock.fastForward(61_000);
  await expect(proof).toBeHidden();
  await expect(action).toBeHidden();
  expect(reads).toHaveLength(1);
});

for (const [name, reply, message] of [
  ['missing fixture', { status: 404 }, 'fixture is missing'],
  ['malformed JSON', { body: '{' }, 'fixture is invalid'],
  ['unavailable fixture', { status: 503 }, 'fixture is unavailable'],
  ['denied fixture request', { status: 403 }, 'Access denied'],
  [
    'wrong source revision',
    { json: { ...fixture, backend_revision: 'other' } },
    'fixture is invalid',
  ],
  [
    'incomplete suggested window',
    {
      json: {
        ...fixture,
        build: {
          ...fixture.build,
          suggested: {
            ...fixture.build.suggested,
            findings: fixture.build.suggested.findings.slice(0, -1),
          },
        },
      },
    },
    'fixture is invalid',
  ],
  ...(['tenant', 'organization'] as const).map(
    (field) =>
      [
        `foreign fixture ${field}`,
        {
          json: {
            ...fixture,
            scope: { ...fixture.scope, [field]: 'other-scope' },
          },
        },
        'Access denied',
      ] as const,
  ),
] as const) {
  test(`fixture: ${name} shows no assignment or suggestion`, async ({
    page,
  }) => {
    await page.route(fixturePath, (route) => route.fulfill(reply));
    await openWorkspace(page);
    await page.getByRole('button', { name: englishAction }).press('Enter');
    const proof = page.locator('#capacity-proof');
    await expect(proof.getByRole('status')).toContainText(message);
    await expect(proof.getByRole('region')).toHaveCount(0);
    await expect(
      proof.getByText(/^(build-X|project-X|Suggested window · not booked)$/),
    ).toHaveCount(0);
  });
}

test('fixture: changing verified scope clears results, denies foreign reads and aborts an in-flight read', async ({
  page,
}) => {
  const reads = await offerFixture(page);
  await openWorkspace(page);
  const action = page.getByRole('button', { name: englishAction });
  const proof = page.locator('#capacity-proof');
  await action.press('Enter');
  await expect(proof.getByRole('region', { name: /build-Y/ })).toBeVisible();
  const scope = page.getByLabel('Company and organization');
  for (const index of ['1', '2']) {
    await scope.selectOption(index);
    await expect(proof).toBeHidden();
    await expect(workspaceConversation(page)).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await openWorkspaceConversation(page);
    await action.press('Enter');
    await expect(proof.getByRole('status')).toContainText('Access denied');
    await expect(proof.getByRole('region')).toHaveCount(0);
  }
  await scope.selectOption('0');
  await expect(proof).toBeHidden();
  expect(reads).toHaveLength(1);

  await page.unroute(fixturePath);
  await page.route(fixturePath, () => {
    // Keep this request pending until the client changes scope.
  });
  const pending = page.waitForRequest(fixturePath);
  await openWorkspaceConversation(page);
  await action.press('Enter');
  await pending;
  const aborted = page.waitForEvent('requestfailed', {
    predicate: (request) =>
      request.url().endsWith('/fixtures/capacity-v1.json'),
  });
  await scope.selectOption('1');
  expect((await aborted).failure()?.errorText).toBe('net::ERR_ABORTED');
  await scope.selectOption('0');
  await expect(proof).toBeHidden();
});
