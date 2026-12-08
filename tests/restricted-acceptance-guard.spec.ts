import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { novaMotion } from './support/preview-browser';
import {
  keycloakOrigin,
  publishedManifests,
  requirePublishedManifest,
  requireRestrictedOptIn,
  workspaceOrigin,
} from './support/restricted-target';
import {
  articleRegistration,
  restrictBrowserTraffic,
} from './support/restricted-traffic';

test('requires explicit disposable opt-in and literal reviewed loopback origins', () => {
  const env = {
    ERP4US_RESTRICTED_TARGET: 'synthetic-disposable-ai-off',
    ERP4US_RESTRICTED_UI_ORIGIN: workspaceOrigin,
    ERP4US_RESTRICTED_IDENTITY_ORIGIN: keycloakOrigin,
  };
  expect(() => requireRestrictedOptIn(env)).not.toThrow();
  expect(() => requireRestrictedOptIn({})).toThrow('Explicit disposable');
  for (const origin of [
    'http://localhost:4200',
    `${workspaceOrigin}/`,
    'http://127.0.0.1:4201',
    'https://example.invalid',
  ]) {
    expect(() =>
      requireRestrictedOptIn({ ...env, ERP4US_RESTRICTED_UI_ORIGIN: origin }),
    ).toThrow('exact loopback origins');
  }
  expect(() =>
    requireRestrictedOptIn({
      ...env,
      ERP4US_RESTRICTED_IDENTITY_ORIGIN: workspaceOrigin,
    }),
  ).toThrow('exact loopback origins');
  expect(() => requireRestrictedOptIn({ ...env, DEBUG: 'pw:api' })).toThrow(
    'Debug logging',
  );
});

test('binds the signed-manifest bytes and rejects mixed, missing or extra roles', () => {
  const manifest = {
    schema_version: 2,
    images: [
      ...Object.entries(publishedManifests).map(([service, digest]) => ({
        service,
        digest: `sha256:${digest}`,
        repository: `ghcr.io/erp4us-org/${
          service === 'preview-identity'
            ? 'preview-keycloak'
            : service === 'workspace-ui'
              ? service
              : `erp4us-runtime-${service}`
        }`,
      })),
      ...['mongo', 'nats'].map((service) => ({
        service,
        digest: `sha256:${'a'.repeat(64)}`,
        repository: `fixture.invalid/${service}`,
      })),
    ],
  };
  function check(images: typeof manifest.images, hash?: string) {
    const bytes = Buffer.from(JSON.stringify({ ...manifest, images }));
    requirePublishedManifest(
      bytes,
      hash ?? createHash('sha256').update(bytes).digest('hex'),
    );
  }
  expect(() => check(manifest.images)).not.toThrow();
  expect(() => check(manifest.images, '0'.repeat(64))).toThrow('SHA-256');
  expect(() => check(manifest.images.slice(1))).toThrow('roles are missing');
  expect(() => check([...manifest.images, manifest.images[0]])).toThrow(
    'Unexpected image role',
  );
  expect(() =>
    check([...manifest.images, { ...manifest.images[0], service: 'registry' }]),
  ).toThrow('Unexpected image role');
  expect(() =>
    check(
      manifest.images.map((image) =>
        image.service === 'workspace-ui'
          ? { ...image, digest: `sha256:${'0'.repeat(64)}` }
          : image,
      ),
    ),
  ).toThrow('Unexpected image role or digest');
});

test('browser traffic guard blocks dispatch and allows only one armed synthetic registration', async ({
  context,
  page,
}) => {
  const reached: string[] = [];
  await context.route('**/*', (route) => {
    reached.push(new URL(route.request().url()).pathname);
    return route.fulfill({
      contentType: 'text/html',
      body: '<title>Fixture only</title>',
    });
  });
  const sku = 'DEMO-GUARD';
  const name = 'Synthetic guard fixture';
  const traffic = await restrictBrowserTraffic(context, sku, name);
  await page.goto(workspaceOrigin);
  const attempt = (path: string, method: string, body?: object) =>
    page.evaluate(
      async ({ path, method, body, headers }) => {
        try {
          return (
            await fetch(path, { method, headers, body: JSON.stringify(body) })
          ).status;
        } catch {
          return 'blocked';
        }
      },
      { path, method, body, headers: novaMotion },
    );
  const article = { sku, name };
  expect(await attempt(articleRegistration, 'POST', article)).toBe('blocked');
  traffic.armRegistration();
  expect(
    await attempt(articleRegistration, 'POST', { ...article, sku: 'WRONG' }),
  ).toBe('blocked');
  expect(await attempt(articleRegistration, 'POST', article)).toBe(200);
  expect(await attempt(articleRegistration, 'POST', article)).toBe('blocked');
  expect(await attempt('/v1/workspace/goals', 'HEAD')).toBe('blocked');
  expect(await attempt('/v1/admin/runtime', 'GET')).toBe('blocked');
  expect(
    await attempt('/v1/admin/services/manufacturing/restart', 'POST'),
  ).toBe('blocked');
  const preview = '/v1/manufacturing/requirements:preview';
  expect(
    await attempt(preview, 'POST', {
      sku: 'NM-1000',
      revision: 'A',
      pieces: '10',
    }),
  ).toBe(200);
  // An aborted top-level navigation can commit Chromium's error document.
  await expect(page.goto('https://model.invalid/inference')).rejects.toThrow(
    'ERR_FAILED',
  );
  expect(reached).toEqual(['/', articleRegistration, preview]);
  expect(traffic.rejected).toBe(7);
});

test('allows only the exact Keycloak confirmation POST and bounds rejected request diagnostics', async ({
  context,
  page,
}) => {
  const realm = '/realms/erp4us-preview';
  const logout = `${realm}/protocol/openid-connect/logout`;
  const confirm = `${logout}/logout-confirm`;
  await context.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<title>Fixture only</title>',
    }),
  );
  const traffic = await restrictBrowserTraffic(context, 'DEMO-GUARD', 'Guard');
  await page.goto(`${keycloakOrigin}${logout}`);
  const submit = (path: string, method: string) =>
    page.evaluate(
      async ({ path, method }) => {
        try {
          return (await fetch(path, { method })).status;
        } catch {
          return 'blocked';
        }
      },
      { path, method },
    );
  const query = '?session_code=synthetic-secret';
  expect(await submit(`${confirm}${query}`, 'POST')).toBe(200);
  expect(await submit(`${confirm}${query}`, 'GET')).toBe('blocked');
  expect(await submit(`${realm}/login-actions/logout-confirm`, 'POST')).toBe(
    'blocked',
  );
  expect(await submit(`${logout}-confirm`, 'POST')).toBe('blocked');
  expect(await submit(`${confirm}/synthetic-secret`, 'POST')).toBe('blocked');
  for (let index = 0; index < 7; index++) {
    expect(await submit('https://other.invalid/synthetic-secret', 'GET')).toBe(
      'blocked',
    );
  }
  const other = {
    kind: 'route',
    method: 'GET',
    origin: 'other',
    path: '[redacted]',
  };
  expect(traffic.diagnostics).toEqual({
    rejected: 11,
    samples: [
      { kind: 'route', method: 'GET', origin: 'identity', path: confirm },
      {
        kind: 'route',
        method: 'POST',
        origin: 'identity',
        path: `${realm}/login-actions/logout-confirm`,
      },
      { kind: 'route', method: 'POST', origin: 'identity', path: '[redacted]' },
      { kind: 'route', method: 'POST', origin: 'identity', path: '[redacted]' },
      ...Array.from({ length: 4 }, () => other),
    ],
  });
});
