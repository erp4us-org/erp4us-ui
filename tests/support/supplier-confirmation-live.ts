import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';

// Extend the issued-order setup of the pinned NovaMotion scenario with the
// backend fixture's distinct preparer, approvers, issuer and buyer.
export async function reviewAndApplySupplierDate(page: Page, plan: string) {
  const headers = (subject: string) => {
    const token = execFileSync(
      'python3',
      [
        '-c',
        'import sys; sys.path.insert(0, "tests/integration"); from identity_fixture import token; print(token(subject=sys.argv[1]))',
        subject,
      ],
      { cwd: '..', encoding: 'utf8' },
    ).trim();
    return {
      Authorization: `Bearer ${token}`,
      'X-Erp4us-Tenant': 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
      'X-Erp4us-Organization': '3e793fb5-75a7-45f6-8f66-45a58fcec674',
    };
  };
  const base = `/v1/procurement/proposals/by-plan/${plan}`;
  const termsPath = `${base.replace('/v1/', '/v2/')}/terms?expected_revision=2`;
  const preparer = headers('synthetic-writer');
  const terms = await page.request.get(termsPath, { headers: preparer });
  expect(terms.status()).toBe(200);
  const draft: {
    revision: number;
    lines: {
      sku: string;
      revision: string | null;
      requested_delivery: {
        date: string;
        actor_id: string;
        terms_revision: number;
      } | null;
    }[];
  } = await terms.json();
  const requestedSku = 'NM-ENDPLATE';
  const requestedDate = '2027-03-12';
  expect(draft.revision).toBe(2);
  const requested_delivery = {
    date: requestedDate,
    actor_id: '242a290f-4bbc-438e-aefe-e3697a8bcd16',
    terms_revision: draft.revision,
  };
  expect(
    draft.lines.find(
      ({ sku, revision }) => sku === requestedSku && revision === null,
    )?.requested_delivery,
  ).toEqual(requested_delivery);
  const neighbors = draft.lines.filter(({ sku }) => sku !== requestedSku);
  expect(neighbors.length).toBeGreaterThan(0);
  for (const neighbor of neighbors)
    expect(neighbor.requested_delivery).toBeNull();
  const approvalPath = `${base}/approval`;
  const department = headers('synthetic-department-approver');
  const pending = await page.request.get(approvalPath, { headers: department });
  expect(pending.status()).toBe(200);
  const { terms_revision, policy_id, policy_revision } = await pending.json();
  expect(terms_revision).toBe(requested_delivery.terms_revision);
  const reviewedTerms = { terms_revision, policy_id, policy_revision };
  for (const stage of ['department', 'budget']) {
    const decision = await page.request.post(approvalPath, {
      headers:
        stage === 'department'
          ? department
          : headers('synthetic-budget-approver'),
      data: { ...reviewedTerms, stage_key: stage, command_id: randomUUID() },
    });
    expect(decision.status(), `${stage} approval status`).toBe(201);
  }
  const orders = `${base}/purchase-orders`;
  const issued = await page.request.post(orders, {
    headers: headers('synthetic-purchase-issuer'),
    data: { ...reviewedTerms, command_id: randomUUID() },
  });
  expect(issued.status()).toBe(201);
  const batch = await issued.json();
  const [order] = batch.purchase_orders;
  const line = order.lines.find(
    (item: { sku: string }) => item.sku === requestedSku,
  );
  expect(line).toBeDefined();
  const linePath = `/${order.purchase_order_id}/lines/${line.purchase_line_id}/supplier-confirmation`;
  const readPath = `${orders.replace('/v1/', '/v2/')}${linePath}`;
  const applyPath = `${orders}${linePath}`;
  const buyer = headers('synthetic-confirmation-buyer');
  const expectedSupply = `${orders}/expected-supply?sku=${requestedSku}`;
  const date = '2027-03-17';
  const excerpt = [
    `Supplier: ${order.supplier.code}`,
    `Purchase order: ${order.purchase_order_id}`,
    `Line: ${line.purchase_line_id}`,
    `Quantity: ${line.pieces} EA`,
    `Delivery date: ${date}`,
  ].join('\n');

  await page.goto('/local-access');
  await page
    .getByLabel('Demo token')
    .fill(buyer.Authorization.slice('Bearer '.length));
  await page.getByRole('button', { name: 'Use for this session' }).click();
  // The purchase order line opens its confirmation with its IDs.
  await page.evaluate((target) => {
    history.pushState(null, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, `/supplier-confirmations?plan=${plan}&order=${order.purchase_order_id}&line=${line.purchase_line_id}`);
  await page.getByLabel('How to enter the confirmation').selectOption('paste');
  await page.getByRole('textbox', { name: 'Source excerpt' }).fill(excerpt);
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  const review = page.getByRole('region', {
    name: 'Review the supplier confirmation',
  });
  await review
    .getByText('Issued line details and source excerpt', { exact: true })
    .click();
  await expect(review).toContainText('Confirmation revision 0', {
    useInnerText: true,
  });
  await expect(review).toContainText('Requested delivery date Mar 12, 2027');
  await expect(review).toContainText('Current confirmed date None recorded');
  await expect(review).toContainText('Proposed versus requested 5 days later', {
    useInnerText: true,
  });
  await expect(review).toContainText(
    'Verified against approved purchase terms',
  );
  await expect(review).toContainText('Recorded by', { useInnerText: true });
  await expect(review).not.toContainText(requested_delivery.actor_id);
  await expect(review).toContainText(
    `Terms revision of the request ${terms_revision}`,
    { useInnerText: true },
  );
  await expect(review).toContainText(line.purchase_line_id);
  const before = await page.request.get(readPath, { headers: buyer });
  expect(before.status()).toBe(200);
  expect(await before.json()).toEqual({
    revision: 0,
    confirmed_delivery_date: null,
    requested_delivery,
  });
  const initialSupply = await page.request.get(expectedSupply, {
    headers: buyer,
  });
  expect(initialSupply.status()).toBe(200);
  const supply = await initialSupply.json();
  const linkedLine = {
    purchase_order_id: order.purchase_order_id,
    purchase_line_id: line.purchase_line_id,
    sku: requestedSku,
    revision: null,
    unit: 'EA',
    ordered_pieces: line.pieces,
  };
  expect(supply).toMatchObject({
    plan_id: plan,
    batch_id: batch.batch_id,
    sku: requestedSku,
    balance_status: 'unavailable',
    outstanding_pieces: null,
    lines: [{ ...linkedLine, delivery: { status: 'unknown' } }],
  });
  expect(
    (await page.request.get(readPath, { headers: department })).status(),
  ).toBe(403);
  const otherScope = headers('synthetic-other-confirmation-buyer');
  otherScope['X-Erp4us-Organization'] = '8af68084-19d6-4e31-8203-f9f4708b9bee';
  expect(
    (await page.request.get(readPath, { headers: otherScope })).status(),
  ).toBe(404);
  expect(
    (await page.request.get(expectedSupply, { headers: department })).status(),
  ).toBe(403);
  expect(
    (await page.request.get(expectedSupply, { headers: otherScope })).status(),
  ).toBe(404);

  const applied = page.waitForResponse(
    (response) =>
      response.url().endsWith(applyPath) &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Confirm and apply date' }).click();
  const result = page.getByRole('region', {
    name: 'Recorded supplier confirmation',
  });
  await expect(result).toContainText('Recorded confirmed date Mar 17, 2027', {
    useInnerText: true,
  });
  const appliedResponse = await applied;
  expect(appliedResponse.status()).toBe(201);
  const recorded = await appliedResponse.json();
  const replay = await page.request.post(applyPath, {
    headers: buyer,
    data: appliedResponse.request().postDataJSON(),
  });
  expect(replay.status()).toBe(200);
  expect(await replay.json()).toEqual(recorded);
  const stored = await page.request.get(readPath, { headers: buyer });
  expect(stored.status()).toBe(200);
  expect(await stored.json()).toEqual({
    revision: 1,
    confirmed_delivery_date: date,
    requested_delivery,
  });
  const updatedSupply = await page.request.get(expectedSupply, {
    headers: buyer,
  });
  expect(updatedSupply.status()).toBe(200);
  expect(await updatedSupply.json()).toMatchObject({
    plan_id: plan,
    balance_status: 'unavailable',
    outstanding_pieces: null,
    lines: [
      {
        ...linkedLine,
        delivery: {
          status: 'confirmed',
          confirmed_delivery_date: date,
          confirmation_revision: 1,
          recorded_at: recorded.recorded_at,
        },
      },
    ],
  });
  const unchanged = await page.request.get(orders, { headers: buyer });
  expect(unchanged.status()).toBe(200);
  expect(await unchanged.json()).toEqual(batch);
}
