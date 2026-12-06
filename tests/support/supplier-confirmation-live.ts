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
  const approvalPath = `${base}/approval`;
  const department = headers('synthetic-department-approver');
  const pending = await page.request.get(approvalPath, { headers: department });
  expect(pending.status()).toBe(200);
  const { terms_revision, policy_id, policy_revision } = await pending.json();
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
  const [line] = order.lines;
  const path = `${orders}/${order.purchase_order_id}/lines/${line.purchase_line_id}/supplier-confirmation`;
  const buyer = headers('synthetic-confirmation-buyer');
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
  await page.getByRole('link', { name: 'Supplier confirmation date' }).click();
  await page.getByLabel('Plan ID').fill(plan);
  await page.getByRole('textbox', { name: 'Source excerpt' }).fill(excerpt);
  await page.getByRole('button', { name: 'Preview evidence' }).click();
  const review = page.getByRole('region', {
    name: 'Review the supplier confirmation',
  });
  await review
    .getByText('Issued line details and source excerpt', { exact: true })
    .click();
  await expect(review).toContainText('Confirmation revision 0', {
    useInnerText: true,
  });
  await expect(review).toContainText(line.purchase_line_id);
  const before = await page.request.get(path, { headers: buyer });
  expect(before.status()).toBe(200);
  expect(await before.json()).toEqual({
    revision: 0,
    confirmed_delivery_date: null,
    requested_delivery_date: null,
  });

  await page.getByRole('button', { name: 'Confirm and apply date' }).click();
  const result = page.getByRole('region', {
    name: 'Recorded supplier confirmation',
  });
  await expect(result).toContainText(`Recorded confirmed date ${date}`, {
    useInnerText: true,
  });
  const stored = await page.request.get(path, { headers: buyer });
  expect(stored.status()).toBe(200);
  expect(await stored.json()).toEqual({
    revision: 1,
    confirmed_delivery_date: date,
    requested_delivery_date: null,
  });
  const unchanged = await page.request.get(orders, { headers: buyer });
  expect(unchanged.status()).toBe(200);
  expect(await unchanged.json()).toEqual(batch);
}
