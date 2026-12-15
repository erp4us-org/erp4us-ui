import { isDeepStrictEqual } from 'node:util';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  openWorkspaceSearch,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import {
  applyName,
  confirmationLine,
  confirmationPreview,
  date,
  extractedField,
  line,
  order,
  organization,
  plan,
  preview,
  read,
  requested,
  reviewName,
  signIn,
  source,
  state,
  supplier,
  tenant,
  write,
} from './support/supplier-confirmation-fixture';
import { workspaceGoal } from './support/workspace-search';
import { formatDate, formatQuantity } from '../src/values';

const current = state(1, '2027-03-15', requested);
const matched = preview();
const wrongSupplier = source.replace('SUP-1042', 'SUP-404');
const otherLine = '00000000-0000-4000-8000-000000000199';
const noMatch = { status: 'no_match' };
const previewOperation = `POST /v2${confirmationPreview}`;
const readOperation = `GET /v2${confirmationLine}`;
const applyOperation = `POST /v1${confirmationLine}`;

const exceptions = {
  'ambiguous date': {
    text: `${source}Delivery date: 2027-03-18\n`,
    review: {
      ...matched,
      extracted: {
        ...matched.extracted,
        proposed_delivery_date: {
          status: 'ambiguous',
          value: null,
          source_lines: [5, 6],
        },
      },
    },
    message: 'Unknown (Ambiguous)',
  },
  'no date': {
    text: source.replace(`Delivery date: ${date}\n`, ''),
    review: {
      ...matched,
      extracted: {
        ...matched.extracted,
        proposed_delivery_date: {
          status: 'missing',
          value: null,
          source_lines: [],
        },
      },
    },
    message: 'Unknown (Missing)',
  },
  'wrong supplier': {
    text: wrongSupplier,
    review: {
      ...matched,
      extracted: {
        ...matched.extracted,
        supplier_code: extractedField('SUP-404', 1),
      },
      resolution: noMatch,
    },
    message: 'no issued purchase line matches',
  },
  'wrong line': {
    text: source.replace(line, otherLine),
    review: {
      ...matched,
      extracted: {
        ...matched.extracted,
        purchase_line_id: extractedField(otherLine, 3),
      },
      resolution: noMatch,
    },
    message: 'no issued purchase line matches',
  },
  'quantity mismatch': {
    text: source.replace('20 EA', '21 EA'),
    review: preview('21'),
    message: 'the confirmed quantity differs',
  },
};

interface Scenario {
  name: string;
  entry?: 'phone' | 'issued-link' | 'workspace-en' | 'workspace-de';
  exception?: keyof typeof exceptions;
  correctedExcerpt?: string;
  outcome:
    'recorded' | 'stopped' | 'read-only' | 'denied' | 'stale' | 'replayed';
}

const scenarios: Scenario[] = [
  { name: 'header paste', outcome: 'recorded' },
  { name: 'phone acknowledgment', entry: 'phone', outcome: 'recorded' },
  { name: 'issued-line deep link', entry: 'issued-link', outcome: 'recorded' },
  { name: 'workspace EN', entry: 'workspace-en', outcome: 'recorded' },
  { name: 'workspace DE', entry: 'workspace-de', outcome: 'recorded' },
  { name: 'ambiguous date', exception: 'ambiguous date', outcome: 'stopped' },
  { name: 'no date', exception: 'no date', outcome: 'stopped' },
  {
    name: 'wrong supplier corrected after verification',
    exception: 'wrong supplier',
    correctedExcerpt: source,
    outcome: 'recorded',
  },
  { name: 'wrong line', exception: 'wrong line', outcome: 'stopped' },
  {
    name: 'quantity mismatch',
    exception: 'quantity mismatch',
    outcome: 'stopped',
  },
  { name: 'missing write grant', outcome: 'read-only' },
  { name: 'owner permission denial', outcome: 'denied' },
  { name: 'stale revision', outcome: 'stale' },
  { name: 'lost response and exact replay', outcome: 'replayed' },
];

const labels = {
  en: {
    goal: 'What do you want to do?',
    phrase: 'Record supplier confirmation',
    plan: 'Plan ID',
    mode: 'How to enter the confirmation',
    supplier: 'Supplier code',
    order: 'Purchase order ID',
    line: 'Purchase line ID',
    quantity: 'Entered quantity',
    date: 'Proposed confirmed date',
    preview: 'Preview evidence',
    review: reviewName,
    apply: applyName,
    recorded: 'Recorded supplier confirmation',
    variance: '5 days later',
  },
  de: {
    goal: 'Was möchtest du tun?',
    phrase: 'Lieferantenbestätigung erfassen',
    plan: 'Plan-ID',
    mode: 'Art der Erfassung',
    supplier: 'Lieferantencode',
    order: 'Bestell-ID',
    line: 'Positions-ID',
    quantity: 'Eingegebene Menge',
    date: 'Vorgeschlagener bestätigter Liefertermin',
    preview: 'Belegvorschau anzeigen',
    review: 'Lieferbestätigung prüfen',
    apply: 'Liefertermin bestätigen und übernehmen',
    recorded: 'Erfasste Lieferbestätigung',
    variance: '5 Tage später',
  },
};

for (const scenario of scenarios) {
  test(`buyer confirmation pilot: ${scenario.name}`, async ({ page }, info) => {
    const { entry, outcome } = scenario;
    const gap = scenario.exception ? exceptions[scenario.exception] : undefined;
    const shouldRecord = outcome === 'recorded' || outcome === 'replayed';
    const expectedExcerpts = [gap?.text ?? source];
    if (scenario.correctedExcerpt)
      expectedExcerpts.push(scenario.correctedExcerpt);
    const expectedReviewRequests = [previewOperation];
    if (gap?.review.resolution.status !== 'no_match')
      expectedReviewRequests.push(readOperation);
    if (scenario.correctedExcerpt)
      expectedReviewRequests.push(previewOperation, readOperation);
    const expectedApplyAttempts =
      outcome === 'replayed'
        ? 2
        : shouldRecord || outcome === 'denied' || outcome === 'stale'
          ? 1
          : 0;
    const expectedRequests = [
      ...expectedReviewRequests,
      ...Array<string>(expectedApplyAttempts).fill(applyOperation),
    ];
    const requests: string[] = [];
    const previews: string[] = [];
    let applyAttempts = 0;
    let remainingApplyActions = 0;
    let wrongWriteAttempts = 0;
    let recordedBody: string | null = null;
    let buyerWrites = 0;
    let persisted = current;
    const recordedAt = '2027-01-03T10:00:00Z';

    await page.route(/\/v[12]\/procurement\//, async (route) => {
      const request = route.request();
      const { pathname, search } = new URL(request.url());
      const operation = `${request.method()} ${pathname}${search}`;
      requests.push(operation);
      const scoped =
        request.headers()['x-erp4us-tenant'] === tenant &&
        request.headers()['x-erp4us-organization'] === organization;
      if (scoped && operation === previewOperation) {
        const body: unknown = request.postDataJSON();
        const text =
          body && typeof body === 'object' && 'text' in body ? body.text : null;
        if (
          text !== expectedExcerpts[previews.length] ||
          !isDeepStrictEqual(body, { text })
        )
          return route.fulfill({ status: 400 });
        const review = previews.length === 0 && gap ? gap.review : matched;
        previews.push(text);
        return route.fulfill({
          json: {
            review,
            current_confirmation:
              review.resolution.status === 'matched' ? persisted : null,
          },
        });
      }
      if (scoped && operation === readOperation) {
        return route.fulfill({ json: persisted });
      }

      applyAttempts++;
      const body: unknown =
        operation === applyOperation ? request.postDataJSON() : null;
      const commandId =
        body && typeof body === 'object' && 'command_id' in body
          ? body.command_id
          : null;
      if (
        !scoped ||
        operation !== applyOperation ||
        remainingApplyActions === 0 ||
        typeof commandId !== 'string' ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(commandId) ||
        !isDeepStrictEqual(body, {
          command_id: commandId,
          expected_revision: current.revision,
          supplier_id: supplier,
          supplier_code: 'SUP-1042',
          confirmed_pieces: '20',
          confirmed_delivery_date: date,
          source_excerpt: source,
        })
      ) {
        wrongWriteAttempts++;
        return route.fulfill({ status: 400 });
      }
      remainingApplyActions--;
      if (outcome === 'denied') return route.fulfill({ status: 403 });
      if (outcome === 'stale') {
        // A different actor's update wins between review and apply.
        persisted = state(2, '2027-03-16', requested);
        return route.fulfill({ status: 409 });
      }

      const replay =
        recordedBody !== null && request.postData() === recordedBody;
      if (!replay) {
        if (persisted.revision !== current.revision) {
          wrongWriteAttempts++;
          return route.fulfill({ status: 409 });
        }
        buyerWrites++;
        recordedBody = request.postData();
        persisted = state(persisted.revision + 1, date, requested);
        if (outcome === 'replayed') return route.abort('failed');
      }
      return route.fulfill({
        status: replay ? 200 : 201,
        json: {
          command_id: commandId,
          revision: persisted.revision,
          previous_confirmed_delivery_date: current.confirmed_delivery_date,
          confirmed_delivery_date: date,
          recorded_at: recordedAt,
        },
      });
    });

    // The source links themselves are exercised by purchase-issuance and material-shortages.
    const issuedLink =
      entry === 'issued-link'
        ? `/supplier-confirmations?plan=${plan}&order=${order}&line=${line}`
        : undefined;
    await signIn(
      page,
      outcome === 'read-only' ? [read] : [read, write],
      issuedLink,
    );
    const german = entry === 'workspace-de';
    const text = german ? labels.de : labels.en;
    if (german) await setWorkspaceLanguage(page, 'de');
    const started = performance.now();
    const prefilled =
      entry === 'workspace-en' || german || entry === 'issued-link';
    if (entry === 'workspace-en' || german) {
      const input = workspaceGoal(page);
      await openWorkspaceSearch(page);
      await input.fill(`${text.phrase} ${plan} ${order} ${line}`);
      await input.press('Enter');
      await expect(page).toHaveURL(/\/supplier-confirmations$/);
      await expect(page.getByRole('main')).toBeFocused();
      expect(
        await page.evaluate(() => JSON.stringify(history.state)),
      ).not.toContain(plan);
    } else if (!issuedLink) {
      await openWorkspaceSearch(page);
      await page
        .getByRole('link', { name: 'Supplier confirmation date' })
        .press('Enter');
      if (entry === 'phone')
        await page.getByLabel(text.mode).selectOption('direct');
    }

    if (!prefilled) await page.getByLabel(text.plan).fill(plan);
    if (prefilled || entry === 'phone') {
      if (prefilled) {
        await expect(page.getByLabel(text.mode)).toHaveValue('direct');
        await expect(page.getByLabel(text.plan)).toHaveValue(plan);
        await expect(page.getByLabel(text.order)).toHaveValue(order);
        await expect(page.getByLabel(text.line)).toHaveValue(line);
      } else {
        await page.getByLabel(text.order).fill(order);
        await page.getByLabel(text.line).fill(line);
      }
      await page.getByLabel(text.supplier).fill('SUP-1042');
      await page.getByLabel(text.quantity).fill('20');
      await page.getByLabel(text.date).fill(date);
    } else {
      await page
        .getByRole('textbox', { name: 'Source excerpt' })
        .fill(expectedExcerpts[0]);
    }
    expect(requests, 'entry must not preview, approve, issue or apply').toEqual(
      [],
    );

    const previewButton = page.getByRole('button', { name: text.preview });
    const review = page.getByRole('region', { name: text.review });
    const apply = page.getByRole('button', { name: text.apply });
    await previewButton.press('Enter');
    await expect(review.getByRole('heading', { level: 2 })).toBeFocused();

    let corrections = 0;
    if (gap) {
      await expect(review).toContainText(gap.message);
      await expect(apply).toHaveCount(0);
      if (scenario.correctedExcerpt) {
        await page
          .getByRole('textbox', { name: 'Source excerpt' })
          .fill(scenario.correctedExcerpt);
        corrections++;
        await expect(review).toHaveCount(0);
        await previewButton.press('Enter');
      }
    }

    if (outcome !== 'stopped') {
      await expect(review.getByRole('heading', { level: 2 })).toBeFocused();
      await expect(review).toContainText('Synthetic bearings (SUP-1042)');
      await expect(
        review.locator('.review-summary').getByRole('definition'),
      ).toHaveText([
        formatDate(german ? 'de' : 'en', requested.date),
        formatDate(german ? 'de' : 'en', current.confirmed_delivery_date!),
        formatDate(german ? 'de' : 'en', date),
        text.variance,
        formatQuantity('en', '20', 'EA'),
        formatQuantity('en', '20', 'EA'),
      ]);
      await page.keyboard.press('Tab');
      await expect(review.locator('summary')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(review.locator('pre')).toHaveJSProperty(
        'textContent',
        source,
      );
      await expect(review).toContainText(plan);
      await page.keyboard.press('Enter');
      expect(requests, 'review must use only the scoped v2 reads').toEqual(
        expectedReviewRequests,
      );
      if (outcome !== 'read-only') {
        await page.keyboard.press('Tab');
        await expect(apply).toBeFocused();
        remainingApplyActions++;
        await page.keyboard.press('Enter');
      }
    }

    if (outcome === 'replayed') {
      await expect(page.getByRole('status')).toContainText(
        'The outcome is unknown',
      );
      const retry = page.getByRole('button', { name: 'Retry the same change' });
      await expect(retry).toBeEnabled();
      remainingApplyActions++;
      await retry.press('Enter');
    }
    const result = page.getByRole('region', { name: text.recorded });
    if (shouldRecord) {
      await expect(result).toContainText(
        formatDate(german ? 'de' : 'en', date),
      );
      await expect(result).toContainText(line);
    } else {
      if (outcome === 'denied' || outcome === 'stale') {
        await expect(page.getByRole('status')).toContainText(
          outcome === 'denied'
            ? 'Access denied for this action'
            : 'The reviewed change conflicts',
        );
      }
      if (outcome === 'read-only')
        await expect(review).toContainText(
          'you do not have permission to apply the date',
        );
      await expect(apply).toHaveCount(0);
      await expect(result).toHaveCount(0);
    }

    const scriptedElapsedMs = Math.round(performance.now() - started);
    const duplicateWrites = Math.max(0, buyerWrites - 1);
    await info.attach('buyer-confirmation-pilot', {
      contentType: 'application/json',
      body: JSON.stringify({
        scenario: scenario.name,
        outcome,
        scriptedElapsedMs,
        humanActiveHandlingMs: null,
        corrections,
        acceptedWithoutCorrection: buyerWrites === 1 && corrections === 0,
        applyAttempts,
        buyerWrites,
        wrongWriteAttempts,
        duplicateWrites,
        finalFixtureRevision: persisted.revision,
      }),
    });
    expect(previews).toEqual(expectedExcerpts);
    expect(requests).toEqual(expectedRequests);
    expect(applyAttempts).toBe(expectedApplyAttempts);
    expect(wrongWriteAttempts).toBe(0);
    expect(duplicateWrites).toBe(0);
    expect(buyerWrites).toBe(shouldRecord ? 1 : 0);
    expect(persisted).toEqual(
      shouldRecord
        ? state(2, date, requested)
        : outcome === 'stale'
          ? state(2, '2027-03-16', requested)
          : current,
    );
    if (entry === 'workspace-en' || german) {
      const scan = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(scan.violations).toEqual([]);
    }
  });
}
