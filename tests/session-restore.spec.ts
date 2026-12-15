import { expect, test, type Page } from '@playwright/test';
import { stubWorkspaceSignIn } from './support/stock-threshold-signin';
import {
  holdWorkspaceAccessOnLoad,
  personalSettings,
} from './support/workspace-preferences';

const issuer = 'https://127.0.0.1:9443/realms/erp4us-preview';
const authorize = `${issuer}/protocol/openid-connect/auth?**`;
const scope = {
  tenant_id: 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
  organization_id: '3e793fb5-75a7-45f6-8f66-45a58fcec674',
};
// Only reviewed return targets survive the provider round trip.
const destination = '/administration/users';

async function signIn(page: Page, prompts: (string | null)[]) {
  await stubWorkspaceSignIn(page, 'synthetic-session-restore', undefined, {
    providerSession: true,
  });
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: '5a7e1f9c-2b1d-4e8a-9c3f-0d4b6a8e2f11',
        display_name: 'Robin Example',
        grants: [{ ...scope, permissions: ['master-data.article.read'] }],
      },
    }),
  );
  page.on('request', (request) => {
    if (request.url().startsWith(`${issuer}/protocol/openid-connect/auth`))
      prompts.push(new URL(request.url()).searchParams.get('prompt'));
  });
  await holdWorkspaceAccessOnLoad(page);
  await page.goto('/local-access');
  await page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
  await expect(personalSettings(page)).toHaveAccessibleName(
    'Personal settings · Robin Example',
  );
}

test('a reload restores the signed-in session through the provider without storing a token', async ({
  page,
}) => {
  const prompts: (string | null)[] = [];
  await signIn(page, prompts);
  await page.goto(destination);
  await expect(personalSettings(page)).toHaveAccessibleName(
    'Personal settings · Robin Example',
  );
  await expect(page).toHaveURL(destination);
  expect(prompts).toEqual([null, 'none']);
  const stored = await page.evaluate(() => [
    ...Object.values({ ...sessionStorage }),
    ...Object.values({ ...localStorage }),
  ]);
  expect(stored.join(' ')).not.toContain('synthetic-session-restore');

  await personalSettings(page).click();
  // The ID token from the sign-in ends the provider session without asking.
  const logout = page.waitForRequest((request) =>
    request.url().startsWith(`${issuer}/protocol/openid-connect/logout?`),
  );
  await page.getByRole('button', { name: 'Sign out' }).click();
  const query = new URL((await logout).url()).searchParams;
  expect(query.get('id_token_hint')).toBe('synthetic-id-token');
  expect(query.get('post_logout_redirect_uri')).toMatch(/\/local-access$/);
  await page.goto(destination);
  await expect(personalSettings(page)).toHaveAccessibleName(
    'Personal settings',
  );
  expect(prompts).toEqual([null, 'none']);
});

test('an ended provider session returns to the page signed out without retrying', async ({
  page,
}) => {
  const prompts: (string | null)[] = [];
  await signIn(page, prompts);
  await page.unroute(authorize);
  await page.route(authorize, (route) => {
    const request = new URL(route.request().url());
    const callback = new URL('/auth/callback', 'http://127.0.0.1:4200');
    callback.searchParams.set('state', request.searchParams.get('state') ?? '');
    callback.searchParams.set('error', 'login_required');
    return route.fulfill({ status: 302, headers: { location: callback.href } });
  });
  await page.goto(destination);
  await expect(page).toHaveURL(destination);
  await expect(page.getByText('Sign-in failed')).toHaveCount(0);
  await expect(personalSettings(page)).toHaveAccessibleName(
    'Personal settings',
  );
  await page.reload();
  await expect(personalSettings(page)).toHaveAccessibleName(
    'Personal settings',
  );
  expect(prompts).toEqual([null, 'none']);
});
