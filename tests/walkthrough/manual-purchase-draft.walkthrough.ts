import { expect, test } from '@playwright/test';
import { openFixtureWorkspace, scope } from './fixture';
import { recordWalkthrough } from './recording';

const prompt = 'Order twenty new input sockets for the machine.';
const article = {
  id: '242a290f-4bbc-438e-aefe-e3697a8bcd16',
  sku: 'NM-1',
  name: 'input sockets',
  revision: 1,
};
const line = {
  description: article.name,
  quantity: '20',
  unit: 'EA',
  price: null,
  supplier_id: null,
  source: null,
};
const missing = ['supplier', 'price'];
const previewPath = '/v1/procurement/manual-draft-preview';
const draftPath = '/v1/procurement/manual-drafts';

test('preview a purchase request, explicitly save the draft and reopen it', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  let draftId: string | undefined;
  let commandId: string | undefined;
  const operations: string[] = [];
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    [
      'master-data.article.read',
      'procurement.manual-draft.write',
      'procurement.manual-draft.read',
    ],
    (route, url) => {
      const request = route.request();
      const method = request.method();
      if (method === 'POST' && url.pathname === previewPath) {
        const body = request.postDataJSON();
        draftId = body.draft_id;
        commandId = body.command_id;
        expect(body).toEqual({
          origin: 'manual',
          draft_id: expect.any(String),
          command_id: expect.any(String),
          input: { kind: 'text', text: prompt },
        });
        operations.push('preview');
        return route.fulfill({
          json: {
            ...scope,
            actor_id: '254474cf-c105-473e-9843-38dd023d8a39',
            quantity: line.quantity,
            unit: line.unit,
            resolution: {
              status: 'exact_article',
              article,
              proposal: {
                draft_id: draftId,
                command: {
                  command_id: commandId,
                  expected_revision: 0,
                  line,
                },
                missing_details: missing,
              },
            },
          },
        });
      }
      if (draftId && url.pathname === `${draftPath}/${draftId}`) {
        if (method === 'POST' && operations.join() === 'preview') {
          expect(request.postDataJSON()).toEqual({
            command_id: commandId,
            expected_revision: 0,
            line,
          });
          operations.push('save');
        } else if (method === 'GET' && operations.join() === 'preview,save') {
          operations.push('reopen');
        } else {
          return undefined;
        }
        return route.fulfill({
          json: {
            draft_id: draftId,
            status: 'draft',
            cost_attribution: 'unsupported',
            revision: 1,
            line: { ...line, supplier: null },
            missing_details: missing,
          },
        });
      }
      return undefined;
    },
  );

  const entry = page.getByRole('link', { name: 'Prepare a purchase draft' });
  await expect(entry).toBeVisible();
  await recordWalkthrough(
    page,
    browser,
    testInfo,
    'manual-purchase-draft-v1',
    'Natural-language purchase draft',
    async (caption) => {
      await caption('Open Prepare a purchase draft from the workspace.');
      await openWorkspaceConversation(page);
      await entry.click();
      const input = page.getByRole('textbox', {
        name: 'Describe what you need to buy',
      });
      await input.pressSequentially(prompt, { delay: 55 });
      await caption('Describe the need in plain language, then preview it.');
      await page.getByRole('button', { name: 'Preview request' }).click();
      await expect(page.getByRole('status')).toHaveText(
        'Review the interpreted request before saving.',
      );
      await expect(
        page.getByRole('link', { name: 'NM-1 — input sockets' }),
      ).toBeVisible();
      await expect(page.getByText('20 EA')).toBeVisible();
      await expect(
        page.getByText('Supplier and unit price are unresolved.'),
      ).toBeVisible();
      expect(operations).toEqual(['preview']);
      const review = page.getByRole('heading', {
        name: 'Review purchase draft',
      });
      const save = page.getByRole('button', {
        name: 'Save draft',
        exact: true,
      });
      await review.evaluate((heading) =>
        heading.scrollIntoView({ block: 'center' }),
      );
      await expect(review).toBeInViewport({ ratio: 1 });
      await expect(save).toBeInViewport({ ratio: 1 });
      await caption(
        'Check the matched Article and 20 pieces. Supplier and price are still missing.',
        4000,
        'poster.png',
      );

      await save.click();
      await expect(page.getByRole('status')).toHaveText('Draft saved.');
      expect(operations).toEqual(['preview', 'save']);
      await caption(
        'Save explicitly. This creates a draft only and places no order.',
        3400,
      );

      await page.getByRole('link', { name: 'Open saved draft' }).click();
      await expect(page).toHaveURL(
        `/purchase-drafts/${draftId}?tenant=${scope.tenant_id}&organization=${scope.organization_id}`,
      );
      await expect(page.getByRole('status')).toHaveText('Draft opened.');
      await expect(page.getByText(article.name, { exact: true })).toBeVisible();
      await caption('Reopen the saved draft to verify its contents.', 3600);
      expect(operations).toEqual(['preview', 'save', 'reopen']);
      expect(
        unexpected,
        'No requests may escape the synthetic fixture',
      ).toEqual([]);
    },
  );
});
import { openWorkspaceConversation } from '../support/workspace-preferences';
