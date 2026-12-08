import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';

const backendRevision = '524a71aa42713a8da6215b724e6d31964a2a14ba';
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

function decodeForecast(build: unknown, service: unknown) {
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
    const [build, service] = await Promise.all([
      readFixture('/fixtures/job-forecast-v1.json', signal),
      readFixture('/fixtures/service-forecast-v1.json', signal),
    ]);
    return { status: 'ready', forecast: decodeForecast(build, service) };
  } catch (error) {
    return {
      status: 'error',
      reason:
        error instanceof FixtureFailure ? error.reason : 'forecastMalformed',
    };
  }
}
