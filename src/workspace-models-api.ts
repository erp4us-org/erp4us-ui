import { readBoundedJson } from './bounded-json';

export const workspaceModelsRoute = '/administration/ai-models';
export const workspaceModelsGrant = 'registry.workspace-model.admin';
const statusPath = '/v1/admin/workspace-models';
const roles = ['fast', 'assistant', 'reasoning', 'embedding'] as const;
const fileStates = [
  'not_configured',
  'unchanged',
  'restart_required',
  'unavailable',
] as const;
const policies = ['loopback_no_upstream', 'trusted_https'] as const;
const capabilities = ['text', 'structured_proposal', 'embedding'] as const;
const observations = [
  'responded',
  'unavailable',
  'timed_out',
  'rejected',
] as const;
const profileReasons = [
  'disabled',
  'unrouted',
  'adapter_unavailable',
  'policy',
  'missing_profile',
  'unsupported_capability',
  'invalid_provider',
  'invalid_secret',
  'invalid_trust_anchor',
  'missing_embedding_settings',
  'invalid_embedding_settings',
  'incompatible_index',
  'invalid_limits',
  'invalid_budget',
  'missing_ledger',
  'ledger_locked',
  'ledger_unsettled',
  'public_demo_paid_disabled',
  'unknown_cost',
  'invalid_price',
] as const;
const budgetReasons = [
  'invalid_budget',
  'not_persistent',
  'ledger_missing',
  'ledger_locked',
  'ledger_unavailable',
  'ledger_unsettled',
  'ledger_uncertain',
  'month_rollover_pending',
] as const;

export type ModelRole = (typeof roles)[number];
type ExactAmount = `${number}`;
type Budget = {
  limit: ExactAmount | null;
  demoCeiling: ExactAmount | null;
} & (
  | {
      state: 'known';
      month: string;
      spent: ExactAmount;
      reserved: ExactAmount;
      available: ExactAmount;
      warning: boolean;
    }
  | { state: 'unknown'; reason: (typeof budgetReasons)[number] }
  | { state: 'not_configured' }
);
export interface ModelProfile {
  role: ModelRole;
  profileId: string | null;
  configured: boolean;
  usable: boolean;
  reason: (typeof profileReasons)[number] | null;
  capability: (typeof capabilities)[number] | null;
  provider: {
    model: string;
    maxInputTokens: number;
    usesOperatorSecretFile: boolean;
  } | null;
  embeddingDimensions: number | null;
  connectionTestAvailable: boolean;
}
interface ModelStatus {
  configurationFile: (typeof fileStates)[number];
  effective: {
    endpointPolicy: (typeof policies)[number];
    profiles: ModelProfile[];
    budget: Budget;
  } | null;
}
type Failure = 'denied' | 'unavailable';
export type ModelStatusResult =
  { kind: 'observed'; status: ModelStatus } | { kind: Failure };
export type ModelTestResult =
  | { kind: 'observed'; observation: (typeof observations)[number] }
  | { kind: Failure | 'ineligible' | 'busy' };

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
): value is T {
  return allowed.some((entry) => entry === value);
}

function amount(value: unknown): value is ExactAmount {
  // Match the exact six-place decimal from Registry; never coerce to a Number.
  return typeof value === 'string' && /^(0|[1-9][0-9]*)\.[0-9]{6}$/.test(value);
}

function unsigned32(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 0xffffffff
  );
}

function decodeBudget(value: unknown): Budget | undefined {
  if (!object(value)) return;
  const {
    currency,
    limit,
    demo_ceiling: demoCeiling,
    state,
    month,
    spent,
    reserved,
    available,
    warning,
    reason,
  } = value;
  if (
    currency !== 'EUR' ||
    (limit !== null && !amount(limit)) ||
    (demoCeiling !== null && !amount(demoCeiling))
  )
    return;
  if (state === 'known') {
    if (
      'reason' in value ||
      typeof month !== 'string' ||
      !/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(month) ||
      !amount(spent) ||
      !amount(reserved) ||
      !amount(available) ||
      typeof warning !== 'boolean'
    )
      return;
    return {
      limit,
      demoCeiling,
      state,
      month,
      spent,
      reserved,
      available,
      warning,
    };
  }
  if (
    ['month', 'spent', 'reserved', 'available', 'warning'].some((key) =>
      Object.hasOwn(value, key),
    )
  )
    return;
  if (state === 'unknown' && oneOf(reason, budgetReasons))
    return { limit, demoCeiling, state, reason };
  if (state === 'not_configured' && !('reason' in value))
    return { limit, demoCeiling, state };
  return;
}

function decodeProvider(value: unknown): ModelProfile['provider'] | undefined {
  if (value === null) return null;
  if (!object(value)) return;
  const {
    protocol,
    model,
    max_input_tokens: maxInputTokens,
    json_mode: jsonMode,
    secret_reference: secretReference,
  } = value;
  if (
    protocol !== 'openai_compatible' ||
    typeof model !== 'string' ||
    !unsigned32(maxInputTokens) ||
    maxInputTokens === 0 ||
    typeof jsonMode !== 'boolean' ||
    (secretReference !== null && secretReference !== 'operator_file')
  )
    return;
  return {
    model,
    maxInputTokens,
    usesOperatorSecretFile: secretReference === 'operator_file',
  };
}

function decodeProfile(
  value: unknown,
  role: ModelRole,
  allowMock: boolean,
): ModelProfile | undefined {
  if (!object(value)) return;
  const {
    role: actualRole,
    profile_id: profileId,
    configured,
    usable,
    reason,
    capability,
    embedding_dimensions: embeddingDimensions,
    connection_test_available: connectionTestAvailable,
  } = value;
  const provider = decodeProvider(value['provider']);
  if (
    actualRole !== role ||
    (profileId !== null && typeof profileId !== 'string') ||
    typeof configured !== 'boolean' ||
    configured !== (profileId !== null) ||
    typeof usable !== 'boolean' ||
    (reason !== null && !oneOf(reason, profileReasons)) ||
    usable !== (reason === null) ||
    (usable && !configured) ||
    (capability !== null && !oneOf(capability, capabilities)) ||
    (embeddingDimensions !== null && !unsigned32(embeddingDimensions)) ||
    provider === undefined ||
    typeof connectionTestAvailable !== 'boolean' ||
    (connectionTestAvailable &&
      (!allowMock ||
        !usable ||
        role === 'embedding' ||
        !provider ||
        provider.usesOperatorSecretFile))
  )
    return;
  return {
    role,
    profileId,
    configured,
    usable,
    reason,
    capability,
    provider,
    embeddingDimensions,
    connectionTestAvailable,
  };
}

function decodeStatus(value: unknown): ModelStatus | undefined {
  if (!object(value)) return;
  const {
    configuration_management: management,
    configuration_file: configurationFile,
    effective,
  } = value;
  if (
    management !== 'operator_file_restart' ||
    !oneOf(configurationFile, fileStates)
  )
    return;
  if (effective === null) return { configurationFile, effective };
  if (!object(effective)) return;
  const { endpoint_policy: endpointPolicy, profiles: rows } = effective;
  const budget = decodeBudget(effective['budget']);
  if (
    !oneOf(endpointPolicy, policies) ||
    !Array.isArray(rows) ||
    rows.length !== roles.length ||
    !budget
  )
    return;
  const profiles: ModelProfile[] = [];
  for (const [index, role] of roles.entries()) {
    const profile = decodeProfile(
      rows[index],
      role,
      endpointPolicy === 'loopback_no_upstream',
    );
    if (!profile) return;
    profiles.push(profile);
  }
  return { configurationFile, effective: { endpointPolicy, profiles, budget } };
}

function ownerRequest(
  path: string,
  method: 'GET' | 'POST',
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return fetch(path, {
    method,
    headers,
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    credentials: 'omit',
    mode: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
  });
}

async function json(response: Response) {
  if (
    response.status !== 200 ||
    response.headers
      .get('Content-Type')
      ?.split(';', 1)[0]
      .trim()
      .toLowerCase() !== 'application/json'
  )
    return;
  return readBoundedJson(response, 32 * 1024);
}

export async function readModelStatus(
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ModelStatusResult> {
  try {
    const response = await ownerRequest(statusPath, 'GET', headers, signal);
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    const status = decodeStatus(await json(response));
    if (status) return { kind: 'observed', status };
  } catch {
    // Transport failures, incompatible installations and malformed evidence
    // leave the status unavailable. Never display raw owner errors.
  }
  return { kind: 'unavailable' };
}

export async function testModelConnection(
  role: ModelRole,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ModelTestResult> {
  try {
    const response = await ownerRequest(
      `${statusPath}/${role}/connection-test`,
      'POST',
      headers,
      signal,
    );
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 409) return { kind: 'ineligible' };
    if (response.status === 429) return { kind: 'busy' };
    const body = await json(response);
    if (object(body) && oneOf(body['observation'], observations))
      return { kind: 'observed', observation: body['observation'] };
  } catch {
    // Do not retry a probe automatically after an unconfirmed outcome.
  }
  return { kind: 'unavailable' };
}
