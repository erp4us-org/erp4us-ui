// Synthetic clock and deterministic stand-in for the proposed ranking worker.
// The sandbox never sends data to a provider or stores a list of selections.
const day = 86_400_000;
const grants = new Map([
  ['k01', 'master-data.article.read'],
  ['k02', 'master-data.partner.read'],
  ['k03', 'sales.order.read'],
  ['k04', 'procurement.purchase-order.read'],
]);

export function searchRanking() {
  const settings = new Map();
  let offset = 0;
  const now = () => Date.now() + offset;
  const allowed = (grant, key) => grant.permissions.includes(grants.get(key));
  const interval = (cadence) => (cadence === 'daily' ? day : 7 * day);
  let timer;
  function schedule() {
    clearTimeout(timer);
    const due = Math.min(...[...settings.values()].map((job) => job.due));
    if (Number.isFinite(due))
      timer = setTimeout(runDue, Math.max(1, due - now())).unref();
  }
  function runDue() {
    for (const job of settings.values()) {
      if (job.cadence === 'off' || job.due > now()) continue;
      job.due = now() + interval(job.cadence);
      job.weights = [];
      const { session, modelPolicy } = job.scenario;
      const grant = session.grants.find(
        (g) =>
          g.tenant_id === job.tenant && g.organization_id === job.organization,
      );
      if (
        grant &&
        session.actor_id === job.actor &&
        modelPolicy.active.assistant
      ) {
        for (const [key, count] of job.counts) {
          if (allowed(grant, key))
            job.weights.push({ key, weight: Math.min(100, count * 10) });
        }
      }
      job.counts.clear();
    }
    schedule();
  }
  return {
    stop() {
      clearTimeout(timer);
    },
    advance() {
      offset += day;
      runDue();
    },
    request({ scenario, grant, method, selection, body, conflict }) {
      const actor = scenario.session.actor_id;
      const policy = scenario.modelPolicy;
      const scope = `${grant.tenant_id}:${grant.organization_id}:${actor}`;
      let job = settings.get(scope);
      const revision = job?.revision ?? 0;
      if (selection || method !== 'GET') {
        if (!body || Object.keys(body).length !== 2) return { status: 400 };
        if (selection && method === 'POST') {
          if (!job || job.cadence === 'off' || body.revision !== revision)
            return { status: 409 };
          if (!grants.has(body.key)) return { status: 422 };
          if (!allowed(grant, body.key)) return { status: 403 };
          job.counts.set(
            body.key,
            Math.min(100, (job.counts.get(body.key) ?? 0) + 1),
          );
          return { status: 204 };
        }
        if (
          selection ||
          method !== 'PUT' ||
          !['off', 'daily', 'weekly'].includes(body.cadence)
        )
          return { status: 400 };
        if (conflict || body.expected_revision !== revision)
          return { status: 409 };
        job = {
          revision: revision + 1,
          cadence: body.cadence,
          actor,
          scenario,
          tenant: grant.tenant_id,
          organization: grant.organization_id,
          due:
            body.cadence === 'off' ? Infinity : now() + interval(body.cadence),
          counts: new Map(),
          weights: [],
        };
        settings.set(scope, job);
        schedule();
      }
      const cadence = job?.cadence ?? 'off';
      const weights = policy.active.assistant
        ? (job?.weights.filter(({ key }) => allowed(grant, key)) ?? [])
        : [];
      const state =
        cadence === 'off'
          ? 'off'
          : !policy.active.assistant
            ? 'unavailable'
            : weights.length
              ? 'ready'
              : 'pending';
      return {
        status: 200,
        json: { revision: job?.revision ?? 0, cadence, state, weights },
      };
    },
  };
}
