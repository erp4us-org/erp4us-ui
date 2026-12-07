import { createHash, X509Certificate } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, sep } from 'node:path';

export const workspaceOrigin = 'http://127.0.0.1:4200';
export const keycloakOrigin = 'https://127.0.0.1:9443';
export const issuer = `${keycloakOrigin}/realms/erp4us-preview`;
export const roles = ['production', 'auditor', 'platform-monitor'] as const;
export type DemoRole = (typeof roles)[number];

// Platform #95's reviewed product-intake-94.json. These are acceptance inputs,
// independent of the UI build and publication workflows.
export const publishedManifests = {
  'article-delivery':
    '7cdb74e0c2db2d9ea886862d93d49d55b12f8ee9c5ae5ce389e6f9b19377e8c2',
  diagnostics:
    '4f4b3f0e2a52b1893e653c2e3c0246fca89bd471d7fd5e9912762d5f48e923d7',
  inventory: '0741b0391466794268a6419834f50904e28e0b5b056fd1b01b106cdf5e2adc3f',
  manufacturing:
    '8489b68a995b90b45726372bc696f37ea826f110276cd49e34d16bda6f75029b',
  'master-data':
    'd533165c40f88f1f3e23825c2f2ee4a535c73e0457174105c83d5f0b8e489fb0',
  procurement:
    '3e6ad81c959731538f984b34dcf792676304a53c48a544702788bb1fb7bd023f',
  sales: 'c5063a1ad6fff96992f863359d4ab215e05be3e4b00255039fac63cb75007207',
  'workspace-ui':
    '61f63953cd9ef1d33004abd5a1412c6142b9128f15bf3473b2e65eed12404b33',
  'preview-identity':
    '6516ee25d7eb95cc6eaf222eace815333314d8f52ddae74fcbcaf7d6d1cd9520',
};

const sha256 = /^[a-f0-9]{64}$/;

export function requireRestrictedOptIn(env: NodeJS.ProcessEnv) {
  if (
    env.ERP4US_RESTRICTED_TARGET !== 'synthetic-disposable-ai-off' ||
    env.ERP4US_RESTRICTED_UI_ORIGIN !== workspaceOrigin ||
    env.ERP4US_RESTRICTED_IDENTITY_ORIGIN !== keycloakOrigin
  ) {
    throw new Error(
      'Explicit disposable AI-off target and exact loopback origins required.',
    );
  }
  if (
    env.DEBUG ||
    env.PWDEBUG ||
    env.NODE_DEBUG ||
    env.PW_TEST_CONNECT_WS_ENDPOINT
  )
    throw new Error(
      'Debug logging and remote browser connections must be disabled.',
    );
}

export function requirePublishedManifest(bytes: Buffer, reviewedSha: string) {
  if (
    !sha256.test(reviewedSha) ||
    createHash('sha256').update(bytes).digest('hex') !== reviewedSha
  )
    throw new Error(
      'The manifest does not match the operator-verified SHA-256.',
    );

  const manifest: unknown = JSON.parse(bytes.toString('utf8'));
  if (
    !manifest ||
    typeof manifest !== 'object' ||
    !('schema_version' in manifest) ||
    manifest.schema_version !== 2 ||
    !('images' in manifest) ||
    !Array.isArray(manifest.images)
  ) {
    throw new Error('Expected the signed Platform product manifest format.');
  }
  const expected = new Map(
    Object.entries(publishedManifests).map(([role, digest]) => {
      const pkg =
        role === 'preview-identity'
          ? 'preview-keycloak'
          : role === 'workspace-ui'
            ? role
            : `erp4us-runtime-${role}`;
      return [role, `ghcr.io/erp4us-org/${pkg}@sha256:${digest}`];
    }),
  );
  expected.set('mongo', 'signed store');
  expected.set('nats', 'signed store');
  for (const image of manifest.images) {
    const ref = expected.get(image?.service);
    if (
      !ref ||
      typeof image.repository !== 'string' ||
      typeof image.digest !== 'string' ||
      !/^sha256:[a-f0-9]{64}$/.test(image.digest) ||
      (ref !== 'signed store' && `${image.repository}@${image.digest}` !== ref)
    ) {
      throw new Error('Unexpected image role or digest in the published pair.');
    }
    expected.delete(image.service);
  }
  if (expected.size !== 0) throw new Error('Required image roles are missing.');
}

function readLocalInput(path: string | undefined, privateFile = false) {
  if (!path || !isAbsolute(path))
    throw new Error('Use an absolute local input path.');
  const resolved = realpathSync(path);
  const fromCheckout = relative(process.cwd(), resolved);
  const stat = statSync(resolved);
  if (
    !fromCheckout.startsWith(`..${sep}`) ||
    !stat.isFile() ||
    stat.size > 64 * 1024 ||
    (privateFile && (stat.mode & 0o077) !== 0)
  ) {
    throw new Error(
      'Use a bounded local file outside the checkout with appropriate permissions.',
    );
  }
  return readFileSync(resolved);
}

export function verifyTargetInputs(env: NodeJS.ProcessEnv) {
  requireRestrictedOptIn(env);
  const manifestSha = env.ERP4US_RESTRICTED_MANIFEST_SHA256 ?? '';
  requirePublishedManifest(
    readLocalInput(env.ERP4US_RESTRICTED_MANIFEST),
    manifestSha,
  );
  const certificate = new X509Certificate(
    readLocalInput(env.ERP4US_RESTRICTED_CERT),
  );
  if (
    !certificate.checkIP('127.0.0.1') ||
    Date.now() < Date.parse(certificate.validFrom) ||
    Date.now() >= Date.parse(certificate.validTo)
  ) {
    throw new Error('Expected the current disposable loopback certificate.');
  }
  const key = certificate.publicKey.export({ type: 'spki', format: 'der' });
  return { tlsPin: createHash('sha256').update(key).digest('base64') };
}

export function readDemoPasswords(path: string | undefined) {
  const value: unknown = JSON.parse(
    readLocalInput(path, true).toString('utf8'),
  );
  const passwords = new Map<DemoRole, string>();
  for (const role of roles) {
    const password: unknown =
      value && typeof value === 'object'
        ? Object.getOwnPropertyDescriptor(value, role)?.value
        : undefined;
    if (typeof password !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(password))
      throw new Error(
        'Expected the three generated default Preview passwords.',
      );
    passwords.set(role, password);
  }
  return passwords;
}
