import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import ownerFixture from './fixtures/cost-forecast-owner-v1.json';
import buildFixture from './fixtures/job-forecast-v1.json';
import serviceFixture from './fixtures/service-forecast-v1.json';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  openWorkspaceConversation,
  setWorkspaceLanguage,
  workspaceConversation,
} from './support/workspace-preferences';

const tenant = 'c0570001-0000-4000-8000-000000000105';
const organization = 'c0570002-0000-4000-8000-000000000105';
const foreign = 'c0570003-0000-4000-8000-000000000105';
const buildPath = '**/fixtures/job-forecast-v1.json';
const servicePath = '**/fixtures/service-forecast-v1.json';
const ownerPath = '**/fixtures/cost-forecast-owner-v1.json';
const englishAction = 'Compare cost forecasts (synthetic)';
const recognizedCase = buildFixture.cases.recognized;

function patchRecognized(changes: Partial<typeof recognizedCase>) {
  return {
    ...buildFixture,
    cases: {
      ...buildFixture.cases,
      recognized: { ...recognizedCase, ...changes },
    },
  };
}

async function connectWorkspace(page: Page, costForecastFixture = true) {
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
  await connectStockReader(page, 'synthetic-cost-planner', undefined, {
    costForecastFixture,
  });
  await page.waitForURL(/\/$/);
}

async function openWorkspace(page: Page, costForecastFixture = true) {
  await connectWorkspace(page, costForecastFixture);
  await openWorkspaceConversation(page);
}

async function offerFixtures(page: Page) {
  const reads: string[] = [];
  for (const [path, json] of [
    [buildPath, buildFixture],
    [servicePath, serviceFixture],
    [ownerPath, ownerFixture],
  ] as const) {
    await page.route(path, async (route) => {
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
      reads.push(path);
      await route.fulfill({ json });
    });
  }
  return reads;
}

for (const locale of ['en', 'de'] as const) {
  test(`fixture: ${locale} exact comparison, source details, keyboard and 320px reflow`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    const reads = await offerFixtures(page);
    await connectWorkspace(page);
    if (locale === 'de') await setWorkspaceLanguage(page, 'de');
    const english = locale === 'en';
    const action = page.getByRole('button', {
      name: english
        ? englishAction
        : 'Kostenprognosen vergleichen (synthetisch)',
    });
    expect(reads).toEqual([]);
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
    await page.keyboard.press('Enter');
    const proof = page.getByRole('region', {
      name: english
        ? 'What will the job cost at completion?'
        : 'Was kostet der Auftrag bis zum Abschluss?',
    });
    await expect(proof.getByRole('status')).toContainText(
      english ? 'ready to compare' : 'zum Vergleich bereit',
    );
    expect([...reads].sort()).toEqual(
      [buildPath, servicePath, ownerPath].sort(),
    );
    const owner = proof.getByRole('region', {
      name: english
        ? 'What does the owner evidence support? (fixture)'
        : 'Was belegt das Quellsystem? (Testdaten)',
    });
    await expect(owner.locator('.owner-commitment')).toHaveText(
      `${english ? '€361.20' : '361,20 €'} · 12 EA · NM-ENDPLATE`,
    );
    await expect(owner).toContainText('EUR');
    await expect(owner).toContainText(ownerFixture.backend_revision);
    await expect(owner.getByRole('listitem')).toHaveCount(10);
    for (const label of english
      ? [
          'Recognized actuals',
          'Open committed work',
          'Estimated completion cost',
          'Completion variance',
        ]
      : [
          'Erfasste Ist-Kosten',
          'Offene gebundene Leistungen',
          'Geschätzte Gesamtkosten',
          'Abschlussabweichung',
        ]) {
      await expect(
        owner.getByRole('listitem').filter({ hasText: label }),
      ).toHaveText(label);
    }
    await expect(owner.locator('strong')).toHaveCount(1);
    await expect(owner.locator('time')).toHaveCount(3);
    const { cutoff, issued_line: line } = ownerFixture.assembly;
    await expect(owner.locator('time').nth(0)).toHaveAttribute(
      'datetime',
      cutoff.as_of,
    );
    await expect(owner.locator('time').nth(1)).toHaveAttribute(
      'datetime',
      cutoff.known_at,
    );
    await expect(owner.locator('time').nth(2)).toHaveAttribute(
      'datetime',
      line.issued_at,
    );
    const provenance = owner.locator('summary');
    await page.keyboard.press('Tab');
    await expect(provenance).toBeFocused();
    await page.keyboard.press('Space');
    await expect(owner.locator('details dd')).toHaveText([
      line.pin.tenant_id,
      line.pin.organization_id,
      line.pin.plan_id,
      line.pin.proposal_id,
      line.pin.sales_order_id,
      line.pin.sales_line_id,
      line.pin.batch_id,
      line.pin.purchase_order_id,
      line.pin.purchase_line_id,
      line.pin.policy_id,
      String(line.pin.terms_revision),
      String(line.pin.policy_revision),
      line.pin.item_revision,
    ]);
    const recognized = proof.getByRole('region', {
      name: english
        ? 'Build after recognition'
        : 'Fertigung nach Ist-Erfassung',
    });
    const initial = proof.getByRole('region', {
      name: english
        ? 'Build before recognition'
        : 'Fertigung vor Ist-Erfassung',
    });
    const alternate = proof.getByRole('region', {
      name: english
        ? 'Build with alternate estimate'
        : 'Fertigung mit alternativer Schätzung',
    });
    const service = proof.getByRole('region', {
      name: english ? 'Service-only project' : 'Reines Dienstleistungsprojekt',
    });
    const unknown = proof.getByRole('region', {
      name: english
        ? 'Build with incomplete evidence'
        : 'Fertigung mit unvollständigen Belegen',
    });
    for (const [card, amounts] of [
      [
        initial,
        [
          '110,000.00',
          '10,000.00',
          '100,000.00',
          '50,000.00',
          '60,000.00',
          '35,000.00',
          '25,000.00',
        ],
      ],
      [
        recognized,
        [
          '110,000.00',
          '10,000.00',
          '100,000.00',
          '60,000.00',
          '50,000.00',
          '25,000.00',
          '25,000.00',
        ],
      ],
      [
        alternate,
        [
          '102,000.00',
          '2,000.00',
          '100,000.00',
          '60,000.00',
          '42,000.00',
          '25,000.00',
          '17,000.00',
        ],
      ],
      [
        service,
        [
          '10,250.03',
          '250.03',
          '10,000.00',
          '3,250.01',
          '7,000.02',
          '0.00',
          '7,000.02',
        ],
      ],
    ] as const) {
      await expect(card.locator('.forecast-amounts dd')).toHaveText(
        amounts.map((amount, index) => {
          if (english)
            return `€${amount}${index === 1 ? ' over baseline' : ''}`;
          const german = amount
            .replaceAll(',', '_')
            .replace('.', ',')
            .replaceAll('_', '.');
          return `${german} €${index === 1 ? ' über dem Kostenplan' : ''}`;
        }),
      );
    }
    await expect(unknown).toContainText(
      english
        ? 'Completion cost and variance: unknown'
        : 'Gesamtkosten und Abweichung: unbekannt',
    );
    await expect(unknown.locator('.forecast-amounts')).toHaveCount(0);
    await expect(recognized.locator('time:visible')).toHaveCount(2);
    await expect(recognized.locator('time:visible').first()).toHaveAttribute(
      'datetime',
      buildFixture.cases.recognized.cutoff.as_of,
    );
    await expect(recognized.locator('time:visible').last()).toHaveAttribute(
      'datetime',
      buildFixture.cases.recognized.cutoff.known_at,
    );
    const sources = recognized.locator('summary');
    await page.keyboard.press('Tab');
    await expect(sources).toBeFocused();
    await page.keyboard.press('Space');
    await expect(
      recognized.getByText('synthetic:recognized/costs').last(),
    ).toBeVisible();
    await expect(recognized.locator('details')).toHaveAttribute('open', '');
    expect(
      await proof.evaluate((panel) => panel.scrollWidth),
    ).toBeLessThanOrEqual(await proof.evaluate((panel) => panel.clientWidth));
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    const audit = await new AxeBuilder({ page })
      .include('erp-cost-forecast-proof')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(audit.violations).toEqual([]);
  });
}

test('fixture: the action is off by default even with a matching verified scope', async ({
  page,
}) => {
  const reads = await offerFixtures(page);
  await openWorkspace(page, false);
  await expect(page.getByRole('button', { name: englishAction })).toHaveCount(
    0,
  );
  expect(reads).toEqual([]);
});

for (const [name, reply, message] of [
  ['missing fixture', { status: 404 }, 'the synthetic fixture is missing'],
  ['malformed JSON', { body: '{' }, 'the synthetic fixture is invalid'],
  [
    'unsupported version',
    { json: { ...buildFixture, fixture_version: 2 } },
    'the synthetic fixture is invalid',
  ],
  [
    'fractional cents',
    {
      json: patchRecognized({
        amounts: { ...recognizedCase.amounts, actual_cents: 6000000.5 },
      }),
    },
    'the synthetic fixture is invalid',
  ],
  [
    'incomplete revision coverage',
    {
      json: patchRecognized({
        sources: {
          ...recognizedCase.sources,
          actuals: recognizedCase.sources.actuals.slice(0, 1),
        },
      }),
    },
    'the synthetic fixture is invalid',
  ],
  [
    'foreign fixture scope',
    {
      json: patchRecognized({
        scope: { ...recognizedCase.scope, job: 'another-job' },
      }),
    },
    'Access denied',
  ],
] as const) {
  test(`fixture: ${name} leaves no amounts on screen`, async ({ page }) => {
    await offerFixtures(page);
    await page.route(buildPath, (route) => route.fulfill(reply));
    await openWorkspace(page);
    await page.getByRole('button', { name: englishAction }).press('Enter');
    const proof = page.locator('#cost-forecast-proof');
    await expect(proof.getByRole('status')).toContainText(message);
    await expect(proof.locator('.forecast-amounts')).toHaveCount(0);
    await expect(proof.locator('.owner-commitment')).toHaveCount(0);
  });
}

const assembly = ownerFixture.assembly;
const issued = assembly.issued_line;
for (const [name, patch, message] of [
  [
    'fractional gross cents',
    { issued_line: { ...issued, gross_cents: 36120.5 } },
    'the synthetic fixture is invalid',
  ],
  [
    'issuance after the cutoff',
    { issued_line: { ...issued, issued_at: '2026-03-20T09:46:41+00:00' } },
    'the synthetic fixture is invalid',
  ],
  [
    'unsupported total',
    { totals: { estimate_at_completion: 36120 } },
    'the synthetic fixture is invalid',
  ],
  [
    'missing unknown inputs',
    { unresolved: [] },
    'the synthetic fixture is invalid',
  ],
  [
    'wrong owner tenant',
    { issued_line: { ...issued, pin: { ...issued.pin, tenant_id: foreign } } },
    'Access denied',
  ],
  [
    'wrong owner organization',
    {
      issued_line: {
        ...issued,
        pin: { ...issued.pin, organization_id: foreign },
      },
    },
    'Access denied',
  ],
] as const) {
  test(`fixture: rejects owner assembly with ${name}`, async ({ page }) => {
    await offerFixtures(page);
    await page.route(ownerPath, (route) =>
      route.fulfill({
        json: { ...ownerFixture, assembly: { ...assembly, ...patch } },
      }),
    );
    await openWorkspace(page);
    await page.getByRole('button', { name: englishAction }).press('Enter');
    const proof = page.locator('#cost-forecast-proof');
    await expect(proof.getByRole('status')).toContainText(message);
    await expect(proof.locator('.owner-commitment')).toHaveCount(0);
  });
}

test('fixture: switching verified tenant or organization discards the proof and denies new reads', async ({
  page,
}) => {
  const reads = await offerFixtures(page);
  await openWorkspace(page);
  const action = page.getByRole('button', { name: englishAction });
  const proof = page.locator('#cost-forecast-proof');
  await action.press('Enter');
  await expect(proof).toContainText('€110,000.00');
  await expect(proof.locator('.owner-commitment')).toBeVisible();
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
    await expect(proof.locator('.forecast-amounts')).toHaveCount(0);
    await expect(proof.locator('.owner-commitment')).toHaveCount(0);
  }
  await scope.selectOption('0');
  await expect(proof).toBeHidden();
  expect(reads).toHaveLength(3);
});

test('fixture: a pending owner response is discarded when the selected scope changes', async ({
  page,
}) => {
  await offerFixtures(page);
  let release: (() => void) | undefined;
  await page.route(ownerPath, async (route) => {
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    await route.fulfill({ json: ownerFixture }).catch(() => {}); // The browser may already have aborted the request.
  });
  await openWorkspace(page);
  const action = page.getByRole('button', { name: englishAction });
  const proof = page.locator('#cost-forecast-proof');
  await action.press('Enter');
  await expect.poll(() => !!release).toBe(true);
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption('1');
  await expect(proof).toBeHidden();
  release?.();
  await scope.selectOption('0');
  await expect(proof).toBeHidden();
  await expect(proof.locator('.owner-commitment')).toHaveCount(0);
});
