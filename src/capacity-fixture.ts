import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';

const backendRevision = 'e01778a103747bcaffecb071f732da994fb0a990';
const requirements = {
  calendar: 'capacityCalendar',
  'exclusive capacity': 'capacityExclusive',
  qualification: 'capacityQualification',
} as const satisfies Record<string, Message>;
const reasons = {
  'committed assignment': 'capacityCommitted',
  downtime: 'capacityDowntime',
  'missing evidence': 'capacityMissingEvidence',
  'verified for entire interval': 'capacityVerified',
} as const satisfies Record<string, Message>;
const states = {
  blocked: 'capacityBlocked',
  unknown: 'capacityUnknown',
  verified: 'capacityVerified',
} as const satisfies Record<string, Message>;

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid capacity object');
  return value as Record<string, unknown>;
}

function identifier(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^[\w /-]{1,80}$/.test(value) ||
    !value.trim()
  )
    throw new Error('Invalid capacity identifier');
  return value;
}

function utc(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value) ||
    new Date(value).toISOString() !== value.replace('Z', '.000Z')
  )
    throw new Error('Invalid capacity timestamp');
  return value;
}

function interval(value: unknown) {
  const raw = object(value);
  const start = utc(raw['start']);
  const end = utc(raw['end']);
  if (start >= end) throw new Error('Invalid capacity interval');
  return { start, end };
}

function revision(value: unknown) {
  const raw = object(value);
  const number = raw['number'];
  if (typeof number !== 'number' || !Number.isSafeInteger(number) || number < 1)
    throw new Error('Invalid capacity revision');
  return { source: identifier(raw['source']), number };
}

function keyOf<T extends object>(table: T, key: unknown): key is keyof T {
  return typeof key === 'string' && Object.hasOwn(table, key);
}

function finding(value: unknown, person: string, bench: string | null) {
  const raw = object(value);
  const resource = object(raw['resource']);
  const name = identifier(resource['name']);
  const role = resource['role'];
  const requirement = raw['requirement'];
  const reason = raw['reason'];
  const state = raw['state'];
  const assignments = raw['assignments'];
  if (
    !keyOf(requirements, requirement) ||
    !keyOf(reasons, reason) ||
    !keyOf(states, state) ||
    !Array.isArray(assignments) ||
    (role === 'person'
      ? name !== person
      : role !== 'bench' || name !== bench || requirement === 'qualification')
  )
    throw new Error('Invalid capacity finding');

  const expectedState =
    reason === 'missing evidence'
      ? 'unknown'
      : reason === 'verified for entire interval'
        ? 'verified'
        : 'blocked';
  if (
    state !== expectedState ||
    (reason === 'committed assignment'
      ? requirement !== 'exclusive capacity' || !assignments.length
      : assignments.length !== 0) ||
    (reason === 'downtime' && requirement !== 'calendar') ||
    (reason === 'missing evidence' && raw['source'] !== null)
  )
    throw new Error('Inconsistent capacity finding');

  return {
    key: `${role}/${requirement}`,
    name,
    requirement: requirements[requirement],
    reason: reasons[reason],
    state,
    source: state === 'unknown' ? null : revision(raw['source']),
    assignments: assignments.map((value: unknown) => {
      const assignment = object(value);
      return {
        job: identifier(assignment['job']),
        interval: interval(assignment['interval']),
      };
    }),
  };
}

function assessment(
  value: unknown,
  expected: keyof typeof states,
  usesBench: boolean,
) {
  const raw = object(value);
  if (
    raw['state'] !== expected ||
    (usesBench ? typeof raw['bench'] !== 'string' : raw['bench'] !== null) ||
    !Array.isArray(raw['findings'])
  )
    throw new Error('Invalid capacity assessment');
  const person = identifier(raw['person']);
  const bench = usesBench ? identifier(raw['bench']) : null;
  const findings = raw['findings'].map((value: unknown) =>
    finding(value, person, bench),
  );
  // Require the full set of rows and a consistent reported outcome. The
  // fixture evaluator alone decides whether any individual requirement fits.
  const nonVerified = findings.filter((row) => row.state !== 'verified');
  if (
    findings.length !== (usesBench ? 5 : 3) ||
    new Set(findings.map((row) => row.key)).size !== findings.length ||
    (expected === 'verified'
      ? nonVerified.length > 0
      : !nonVerified.some((row) => row.state === expected)) ||
    (expected === 'unknown' &&
      nonVerified.some((row) => row.state === 'blocked'))
  )
    throw new Error('Incomplete or inconsistent capacity assessment');
  return {
    interval: interval(raw['interval']),
    outcome: states[expected],
    person,
    bench,
    findings,
    nonVerified,
  };
}

function decodeCapacity(value: unknown) {
  const raw = object(value);
  if (
    raw['fixture_version'] !== 1 ||
    raw['backend_revision'] !== backendRevision
  )
    throw new Error('Unsupported capacity fixture');
  const scope = object(raw['scope']);
  if (
    identifier(scope['tenant']) !== 'synthetic-tenant' ||
    identifier(scope['organization']) !== 'synthetic-organization'
  )
    throw new FixtureFailure('capacityDenied');
  const build = object(raw['build']);
  const service = object(raw['service']);
  if (build['skill'] !== 'acceptance-test' || service['skill'] !== 'consulting')
    throw new Error('Unexpected capacity qualification');

  return {
    backendRevision,
    cutoff: utc(raw['as_of']),
    cases: [
      {
        title: 'capacityBuild',
        job: identifier(build['job']),
        source: revision(build['source']),
        skill: 'capacityAcceptanceSkill',
        windows: [
          {
            title: 'capacityRequested',
            view: assessment(build['requested'], 'blocked', true),
          },
          {
            title: 'capacitySwap',
            view: assessment(build['bench_swap'], 'blocked', true),
          },
          {
            title: 'capacitySuggested',
            view: assessment(build['suggested'], 'verified', true),
          },
          {
            title: 'capacityWithoutEvidence',
            view: assessment(raw['unknown'], 'unknown', true),
          },
        ],
      },
      {
        title: 'capacityService',
        job: identifier(service['job']),
        source: revision(service['source']),
        skill: 'capacityConsultingSkill',
        windows: [
          {
            title: 'capacityRequested',
            view: assessment(service['requested'], 'blocked', false),
          },
          {
            title: 'capacitySuggested',
            view: assessment(service['suggested'], 'verified', false),
          },
        ],
      },
    ] as const,
  };
}

type FixtureError =
  | 'capacityDenied'
  | 'capacityMalformed'
  | 'capacityMissing'
  | 'capacityUnavailable';

class FixtureFailure extends Error {
  constructor(readonly reason: FixtureError) {
    super(reason);
  }
}

export async function readCapacityProof(
  signal: AbortSignal,
): Promise<
  | { status: 'ready'; capacity: ReturnType<typeof decodeCapacity> }
  | { status: 'error'; reason: FixtureError }
> {
  let response: Response;
  try {
    response = await fetch('/fixtures/capacity-v1.json', {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      redirect: 'error',
    });
  } catch {
    return { status: 'error', reason: 'capacityUnavailable' };
  }
  if (response.status === 401 || response.status === 403)
    return { status: 'error', reason: 'capacityDenied' };
  if (response.status === 404)
    return { status: 'error', reason: 'capacityMissing' };
  if (response.status !== 200)
    return { status: 'error', reason: 'capacityUnavailable' };

  try {
    return {
      status: 'ready',
      capacity: decodeCapacity(await readBoundedJson(response, 24 * 1024)),
    };
  } catch (error) {
    return {
      status: 'error',
      reason:
        error instanceof FixtureFailure
          ? error.reason
          : signal.aborted
            ? 'capacityUnavailable'
            : 'capacityMalformed',
    };
  }
}
