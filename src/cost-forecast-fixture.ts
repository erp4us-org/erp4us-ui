import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';

const backendRevision = '524a71aa42713a8da6215b724e6d31964a2a14ba';
const ownerRevision = '7271b9d46e9e857fdbc84293a20a8932782f0750';
const ownerScope = [
  '00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000002',
] as const;
const ownerReferences = [
  ['tenant_id', 'forecastOwnerTenant'],
  ['organization_id', 'forecastOwnerOrganization'],
  ['plan_id', 'forecastOwnerPlan'],
  ['proposal_id', 'forecastOwnerProposal'],
  ['sales_order_id', 'forecastOwnerSalesOrder'],
  ['sales_line_id', 'forecastOwnerSalesLine'],
  ['batch_id', 'forecastOwnerBatch'],
  ['purchase_order_id', 'forecastOwnerOrder'],
  ['purchase_line_id', 'forecastOwnerLine'],
  ['policy_id', 'forecastOwnerPolicy'],
] as const satisfies readonly (readonly [string, Message])[];
const ownerUnresolved = [
  ['approved_baseline', 'forecastBaseline'],
  ['comparable_plan', 'forecastComparablePlan'],
  ['recognized_actuals', 'forecastActuals'],
  ['open_commitments', 'forecastCommitted'],
  ['rates_and_quotes', 'forecastOwnerRates'],
  ['uncommitted_remaining_estimate', 'forecastOther'],
  ['remaining_cost', 'forecastRemaining'],
  ['estimate_at_completion', 'forecastCompletion'],
  ['completion_variance', 'forecastVariance'],
  ['actual_variance', 'forecastOwnerActualVariance'],
] as const satisfies readonly (readonly [string, Message])[];
const buildScope = ['synthetic-novamotion', 'factory', 'build-01'] as const;
const serviceScope = [
  'synthetic-consultancy',
  'delivery',
  'project-01',
] as const;
const sourceRoles = [
  ['baseline', 'forecastBaseline'],
  ['comparable_plan', 'forecastComparablePlan'],
  ['actuals', 'forecastActuals'],
  ['commitments', 'forecastCommitted'],
  ['other_estimate', 'forecastOther'],
] as const satisfies readonly (readonly [string, Message])[];

interface SourceRevision {
  source: string;
  revision: number;
  through: string;
  recordedAt: string;
}

interface Cutoff {
  asOf: string;
  knownAt: string;
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid fixture object');
  return value as Record<string, unknown>;
}

function utc(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+00:00$/.test(value) ||
    new Date(value).toISOString() !== value.replace('+00:00', '.000Z')
  )
    throw new Error('Invalid fixture cutoff');
  return value;
}

function scopedCutoff(
  view: Record<string, unknown>,
  [tenant, organization, job]: typeof buildScope | typeof serviceScope,
): Cutoff {
  const scope = object(view['scope']);
  if (
    scope['tenant'] !== tenant ||
    scope['organization'] !== organization ||
    scope['job'] !== job
  )
    throw new FixtureFailure('forecastDenied');
  if (view['currency'] !== 'EUR') throw new Error('Invalid fixture currency');
  const cutoff = object(view['cutoff']);
  const asOf = utc(cutoff['as_of']);
  const knownAt = utc(cutoff['known_at']);
  if (knownAt < asOf) throw new Error('Invalid knowledge cutoff');
  return { asOf, knownAt };
}

function cents(value: unknown): bigint {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    throw new Error('Invalid fixture cents');
  return BigInt(value);
}

function decodeHistory(
  history: unknown,
  cutoff: Cutoff,
  role: (typeof sourceRoles)[number][0],
): SourceRevision[] {
  if (!Array.isArray(history) || !history.length)
    throw new Error('Missing fixture revisions');
  const revisions = history.map((entry: unknown, index) => {
    const ref = object(entry);
    const source = ref['source'];
    const revision = index + 1;
    const through = utc(ref['through']);
    const recordedAt = utc(ref['recorded_at']);
    if (
      typeof source !== 'string' ||
      !/^synthetic:[\w/-]+$/.test(source) ||
      ref['revision'] !== revision ||
      through > cutoff.asOf ||
      recordedAt > cutoff.knownAt
    )
      throw new Error('Invalid fixture revision');
    return { source, revision, through, recordedAt };
  });
  if (
    role === 'baseline'
      ? revisions.length !== 1
      : revisions.at(-1)?.through !== cutoff.asOf
  )
    throw new Error('Incomplete fixture revision coverage');
  return revisions;
}

function decodeComplete(
  raw: unknown,
  scope: typeof buildScope | typeof serviceScope,
) {
  const view = object(raw);
  const cutoff = scopedCutoff(view, scope);
  if (view['status'] !== 'complete') throw new Error('Invalid fixture status');
  const amounts = object(view['amounts']);
  const baseline = cents(amounts['baseline_cents']);
  const actuals = cents(amounts['actual_cents']);
  const committed = cents(amounts['open_committed_cents']);
  const other = cents(amounts['other_estimate_cents']);
  const completion = cents(amounts['eac_cents']);
  const remaining = committed + other;
  if (actuals + remaining !== completion)
    throw new Error('Inconsistent fixture total');
  const sources = object(view['sources']);
  return {
    cutoff,
    scope: scope.join(' / '),
    baseline,
    actuals,
    committed,
    other,
    remaining,
    completion,
    variance: completion - baseline,
    sources: sourceRoles.map(([role, label]) => ({
      label,
      revisions: decodeHistory(sources[role], cutoff, role),
    })),
  };
}

function fixtureCases(raw: unknown) {
  const fixture = object(raw);
  if (
    fixture['fixture_version'] !== 1 ||
    fixture['backend_revision'] !== backendRevision
  )
    throw new Error('Unsupported forecast fixture');
  return object(fixture['cases']);
}

function positiveInteger(value: unknown, maximum: number): number {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > maximum
  )
    throw new Error('Invalid issued-line integer');
  return value;
}

function decodeOwnerAssembly(raw: unknown) {
  const fixture = object(raw);
  if (
    fixture['fixture_version'] !== 1 ||
    fixture['backend_revision'] !== ownerRevision
  )
    throw new Error('Unsupported owner assembly fixture');

  const assembly = object(fixture['assembly']);
  const unresolved = assembly['unresolved'];
  if (
    Object.keys(assembly).length !== 4 ||
    assembly['issued_line_status'] !== 'available' ||
    !Array.isArray(unresolved) ||
    unresolved.length !== ownerUnresolved.length ||
    !ownerUnresolved.every(([key], index) => unresolved[index] === key)
  )
    throw new Error('Invalid owner assembly outcome');

  const cutoff = object(assembly['cutoff']);
  const line = object(assembly['issued_line']);
  const pin = object(line['pin']);
  // Owner test provenance is distinct from the browser fixture session gate.
  if (
    pin['tenant_id'] !== ownerScope[0] ||
    pin['organization_id'] !== ownerScope[1]
  )
    throw new FixtureFailure('forecastDenied');
  const references = ownerReferences.map(([key, label]) => {
    const value = pin[key];
    if (
      typeof value !== 'string' ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value) ||
      value === '00000000-0000-0000-0000-000000000000'
    )
      throw new Error('Invalid issued-line reference');
    return { label, value };
  });
  const asOf = utc(cutoff['as_of']);
  const knownAt = utc(cutoff['known_at']);
  const issuedAt = utc(line['issued_at']);
  const currency = line['currency'];
  const sku = pin['sku'];
  const itemRevision = pin['item_revision'];
  if (
    issuedAt > asOf ||
    asOf > knownAt ||
    currency !== 'EUR' ||
    typeof sku !== 'string' ||
    !/^[A-Z0-9-]{1,64}$/.test(sku) ||
    (itemRevision !== null &&
      (typeof itemRevision !== 'string' ||
        !/^[A-Za-z0-9._-]{1,32}$/.test(itemRevision)))
  )
    throw new Error('Invalid issued-line evidence');

  return {
    revision: ownerRevision,
    asOf,
    knownAt,
    issuedAt,
    currency,
    sku,
    itemRevision,
    pieces: positiveInteger(line['ordered_pieces'], 1_000_000),
    gross: cents(line['gross_cents']),
    termsRevision: positiveInteger(pin['terms_revision'], 2_147_483_647),
    policyRevision: positiveInteger(pin['policy_revision'], 2_147_483_647),
    references,
    unresolved: ownerUnresolved.map(([, label]) => label),
  };
}

function decodeForecast(build: unknown, service: unknown, owner: unknown) {
  const cases = fixtureCases(build);
  const incomplete = object(cases['incomplete']);
  const incompleteCutoff = scopedCutoff(incomplete, buildScope);
  if (
    incomplete['status'] !== 'unknown' ||
    incomplete['missing'] !== 'other_estimate' ||
    'amounts' in incomplete ||
    'sources' in incomplete
  )
    throw new Error('Invalid unknown fixture');
  return {
    backendRevision,
    owner: decodeOwnerAssembly(owner),
    incompleteCutoff,
    scenarios: [
      {
        title: 'forecastRecognized',
        view: decodeComplete(cases['recognized'], buildScope),
      },
      {
        title: 'forecastAlternate',
        view: decodeComplete(cases['alternative'], buildScope),
      },
      {
        title: 'forecastInitial',
        view: decodeComplete(cases['initial'], buildScope),
      },
      {
        title: 'forecastService',
        view: decodeComplete(fixtureCases(service)['service'], serviceScope),
      },
    ] satisfies { title: Message; view: ReturnType<typeof decodeComplete> }[],
  };
}

export type ForecastProof = ReturnType<typeof decodeForecast>;
type FixtureError =
  | 'forecastMissing'
  | 'forecastMalformed'
  | 'forecastDenied'
  | 'forecastUnavailable';

class FixtureFailure extends Error {
  constructor(readonly reason: FixtureError) {
    super(reason);
  }
}

async function readFixture(
  path: string,
  signal: AbortSignal,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      redirect: 'error',
    });
  } catch {
    throw new FixtureFailure('forecastUnavailable');
  }
  if (response.status === 401 || response.status === 403)
    throw new FixtureFailure('forecastDenied');
  if (response.status === 404) throw new FixtureFailure('forecastMissing');
  if (response.status !== 200) throw new FixtureFailure('forecastUnavailable');
  return readBoundedJson(response, 16 * 1024);
}

export async function readForecastProof(
  signal: AbortSignal,
): Promise<
  | { status: 'ready'; forecast: ForecastProof }
  | { status: 'error'; reason: FixtureError }
> {
  try {
    const [build, service, owner] = await Promise.all([
      readFixture('/fixtures/job-forecast-v1.json', signal),
      readFixture('/fixtures/service-forecast-v1.json', signal),
      readFixture('/fixtures/cost-forecast-owner-v1.json', signal),
    ]);
    return { status: 'ready', forecast: decodeForecast(build, service, owner) };
  } catch (error) {
    return {
      status: 'error',
      reason:
        error instanceof FixtureFailure ? error.reason : 'forecastMalformed',
    };
  }
}
