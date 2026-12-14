import { readBoundedJson } from './bounded-json';

// Configured runtime diagnostics v2 (erp4us#612, #614). Read-only.
export const runtimeV2Path = '/v2/admin/runtime';
export const runtimeV2Grants = [
  'platform.services.read',
  'platform.runtime.read',
] as const;
const maxReplicas = 128;

type Missing = 'unavailable' | 'unsupported' | 'exited';
export type Measurement<T> =
  { state: 'available'; value: T } | { state: Missing; value: null };

export type ReplicaState =
  | 'created'
  | 'running'
  | 'paused'
  | 'restarting'
  | 'removing'
  | 'exited'
  | 'dead'
  | 'unsupported';

export type Replica =
  | { replica: number; state: 'unavailable' }
  | {
      replica: number;
      state: ReplicaState;
      observedAt: number;
      startedAt: number | null;
      uptimeMs: number | null;
      restarts: Measurement<number>;
      image: string | null;
      imageTag: string | null;
      imageDigest: string | null;
      cpuPercent: Measurement<number>;
      memoryBytes: Measurement<number>;
      memoryLimitBytes: Measurement<number>;
      volumeMounts: number;
    };

export interface ServiceRuntime {
  id: string;
  state: 'present' | 'absent' | 'unavailable' | 'unsupported';
  replicas: Replica[];
}

export type Candidate =
  | { state: 'not_configured' | 'unavailable' }
  | {
      state: 'verified';
      version: string;
      manifest: string;
      relation: 'older' | 'newer' | 'same' | 'version_conflict';
    };

export type Versions =
  | { state: 'not_configured' | 'unavailable' | 'stale' }
  | {
      state: 'available';
      observedAt: number;
      installed: { version: string; manifest: string };
      candidate: Candidate;
    };

export type RuntimeV2 =
  | {
      state: 'fresh';
      observedAt: number;
      expiresAt: number;
      services: ServiceRuntime[];
      versions: Versions;
    }
  | { state: 'stale'; observedAt: number | null }
  | { state: 'unsupported' | 'unavailable' | 'denied' | 'missing' | 'invalid' };

const object = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const timestamp = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= 253402300799999;
const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const exactKeys = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));
const serviceId = /^[a-z][a-z0-9-]{0,62}$/;
const release = /^[a-zA-Z0-9.-]{1,128}$/;
const manifest = /^[a-f0-9]{64}$/;
const digest = /^sha256:[a-f0-9]{64}$/;
const replicaStates: readonly ReplicaState[] = [
  'created',
  'running',
  'paused',
  'restarting',
  'removing',
  'exited',
  'dead',
  'unsupported',
];

function measurement<T>(
  raw: unknown,
  valid: (value: unknown) => value is T,
): Measurement<T> | null {
  const value = object(raw);
  if (!value || !exactKeys(value, ['state', 'value'])) return null;
  if (value['state'] === 'available')
    return valid(value['value'])
      ? { state: 'available', value: value['value'] }
      : null;
  const state = value['state'];
  return (state === 'unavailable' ||
    state === 'unsupported' ||
    state === 'exited') &&
    value['value'] === null
    ? { state, value: null }
    : null;
}

const cpu = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
const text = (value: unknown, max: number): value is string | null =>
  value === null ||
  (typeof value === 'string' &&
    value.length <= max &&
    !/[\u0000-\u001f\u007f]/.test(value));

function decodeReplica(raw: unknown): Replica | null {
  const value = object(raw);
  if (!value) return null;
  const replica = value['replica'];
  if (!Number.isSafeInteger(replica) || (replica as number) < 1) return null;
  if (
    value['state'] === 'unavailable' &&
    exactKeys(value, ['replica', 'state'])
  )
    return { replica: replica as number, state: 'unavailable' };
  const state = replicaStates.find((known) => known === value['state']);
  const restarts = measurement(value['restart_count'], count);
  const cpuPercent = measurement(value['cpu_percent'], cpu);
  const memoryBytes = measurement(value['memory_bytes'], count);
  const memoryLimitBytes = measurement(value['memory_limit_bytes'], count);
  const {
    observed_at_unix_ms,
    started_at_unix_ms,
    uptime_ms,
    configured_image,
    configured_image_tag,
    image_config_digest,
    metrics_at_unix_ms,
    volume_mount_count,
  } = value;
  if (
    !state ||
    !restarts ||
    !cpuPercent ||
    !memoryBytes ||
    !memoryLimitBytes ||
    !measurement(value['writable_layer_bytes'], count) ||
    !measurement(value['volume_used_bytes'], count) ||
    !timestamp(observed_at_unix_ms) ||
    !(started_at_unix_ms === null || timestamp(started_at_unix_ms)) ||
    !(uptime_ms === null || count(uptime_ms)) ||
    (uptime_ms !== null && state !== 'running') ||
    !text(configured_image, 255) ||
    !text(configured_image_tag, 128) ||
    !(
      image_config_digest === null ||
      (typeof image_config_digest === 'string' &&
        digest.test(image_config_digest))
    ) ||
    !(metrics_at_unix_ms === null || timestamp(metrics_at_unix_ms)) ||
    !Number.isSafeInteger(volume_mount_count) ||
    (volume_mount_count as number) < 0 ||
    (volume_mount_count as number) > 256
  )
    return null;
  return {
    replica: replica as number,
    state,
    observedAt: observed_at_unix_ms,
    startedAt: started_at_unix_ms,
    uptimeMs: uptime_ms,
    restarts,
    image: configured_image,
    imageTag: configured_image_tag,
    imageDigest: image_config_digest,
    cpuPercent,
    memoryBytes,
    memoryLimitBytes,
    volumeMounts: volume_mount_count as number,
  };
}

function decodeService(raw: unknown): ServiceRuntime | null {
  const value = object(raw);
  if (!value || !exactKeys(value, ['id', 'state', 'instances'])) return null;
  const { id, state, instances } = value;
  if (
    typeof id !== 'string' ||
    !serviceId.test(id) ||
    !(
      state === 'present' ||
      state === 'absent' ||
      state === 'unavailable' ||
      state === 'unsupported'
    ) ||
    !Array.isArray(instances) ||
    instances.length > maxReplicas ||
    (state !== 'present' && instances.length > 0)
  )
    return null;
  const replicas: Replica[] = [];
  for (const instance of instances) {
    const replica = decodeReplica(instance);
    // Ordered by Compose replica number, without duplicates.
    if (!replica || replica.replica <= (replicas.at(-1)?.replica ?? 0))
      return null;
    replicas.push(replica);
  }
  return { id, state, replicas };
}

function decodeCandidate(raw: unknown): Candidate | null {
  const value = object(raw);
  if (!value) return null;
  if (
    (value['state'] === 'not_configured' || value['state'] === 'unavailable') &&
    exactKeys(value, ['state'])
  )
    return { state: value['state'] };
  const { state, platform_version, manifest_sha256, relation } = value;
  return state === 'verified' &&
    exactKeys(value, [
      'state',
      'platform_version',
      'manifest_sha256',
      'relation',
    ]) &&
    typeof platform_version === 'string' &&
    release.test(platform_version) &&
    typeof manifest_sha256 === 'string' &&
    manifest.test(manifest_sha256) &&
    (relation === 'older' ||
      relation === 'newer' ||
      relation === 'same' ||
      relation === 'version_conflict')
    ? {
        state,
        version: platform_version,
        manifest: manifest_sha256,
        relation,
      }
    : null;
}

function decodeVersions(raw: unknown): Versions | null {
  const value = object(raw);
  if (!value) return null;
  const state = value['state'];
  if (
    (state === 'not_configured' ||
      state === 'unavailable' ||
      state === 'stale') &&
    exactKeys(value, ['state'])
  )
    return { state };
  if (
    state !== 'available' ||
    !exactKeys(value, [
      'state',
      'observed_at_unix_ms',
      'installed',
      'candidate',
    ])
  )
    return null;
  const installed = object(value['installed']);
  const candidate = decodeCandidate(value['candidate']);
  const observedAt = value['observed_at_unix_ms'];
  if (
    !timestamp(observedAt) ||
    !candidate ||
    !installed ||
    !exactKeys(installed, ['platform_version', 'manifest_sha256']) ||
    typeof installed['platform_version'] !== 'string' ||
    !release.test(installed['platform_version']) ||
    typeof installed['manifest_sha256'] !== 'string' ||
    !manifest.test(installed['manifest_sha256'])
  )
    return null;
  return {
    state,
    observedAt,
    installed: {
      version: installed['platform_version'],
      manifest: installed['manifest_sha256'],
    },
    candidate,
  };
}

/** Decodes a report; values are shown only while `now` is before expiry. */
export function decodeRuntimeV2(raw: unknown, now: number): RuntimeV2 {
  const value = object(raw);
  const versions = value && decodeVersions(value['versions']);
  if (
    !value ||
    !versions ||
    !exactKeys(value, [
      'state',
      'observed_at_unix_ms',
      'expires_at_unix_ms',
      'services',
      'versions',
    ])
  )
    return { state: 'invalid' };
  const state = value['state'];
  const observedAt = value['observed_at_unix_ms'];
  const expiresAt = value['expires_at_unix_ms'];
  if (state === 'unsupported' || state === 'unavailable')
    return value['services'] === null ? { state } : { state: 'invalid' };
  if (state === 'stale')
    return value['services'] === null &&
      (observedAt === null || timestamp(observedAt))
      ? { state: 'stale', observedAt }
      : { state: 'invalid' };
  const services = value['services'];
  if (
    state !== 'fresh' ||
    !timestamp(observedAt) ||
    !timestamp(expiresAt) ||
    expiresAt <= observedAt ||
    !Array.isArray(services) ||
    services.length > 32
  )
    return { state: 'invalid' };
  const decoded: ServiceRuntime[] = [];
  for (const service of services) {
    const row = decodeService(service);
    const previous = decoded.at(-1);
    // Rows are ordered by catalog id.
    if (!row || (previous && row.id <= previous.id))
      return { state: 'invalid' };
    decoded.push(row);
  }
  if (
    decoded.reduce((total, row) => total + row.replicas.length, 0) > maxReplicas
  )
    return { state: 'invalid' };
  if (now < observedAt || now >= expiresAt)
    return { state: 'stale', observedAt };
  return {
    state: 'fresh',
    observedAt,
    expiresAt,
    services: decoded,
    versions,
  };
}

export async function readRuntimeV2(
  headers: { Authorization: string },
  signal: AbortSignal,
): Promise<RuntimeV2> {
  try {
    const response = await fetch(runtimeV2Path, {
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
    });
    if (response.status === 200)
      return decodeRuntimeV2(
        await readBoundedJson(response, 256 * 1024),
        Date.now(),
      );
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403)
      return { state: 'denied' };
    // Deployments before erp4us#612 have no v2 route.
    if (response.status === 404 || response.status === 405)
      return { state: 'missing' };
  } catch {
    // No response bodies or upstream errors are exposed to the UI.
  }
  return { state: 'unavailable' };
}
