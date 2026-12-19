// "Meine Aufgaben" (erp4us#826, registry-workspace-tasks-v1) in the
// NovaMotion simulation. Like Registry, items are derived on every read from
// the simulated owners' lists (order board, new mail, supplier invoices);
// nothing is stored per item. Doing the step in its owner closes the item.
// `shared: false` is the solo company: everything open is simply "mine".
// `shared: true` gives sales and purchasing a colleague each, with take-overs
// and absence. Names are synthetic.
const sharedAreas = new Set(['sales', 'purchasing']);

const item = (kind, record, area, params, text, extra = {}) => ({
  id: `${kind}:${record.id}`,
  kind,
  record,
  area,
  title: { key: `task.${kind}`, params, text },
  severity: 'info',
  derived_at: new Date().toISOString(),
  ...extra,
});

/** Open work from the simulated owners, in Registry's order. */
function derive({ board, mails, invoices }) {
  const items = [];
  for (const card of board?.items ?? []) {
    const order = card.record.number ?? '';
    const customer = card.title ?? '';
    const reason = card.reasons?.[0];
    const detail = reason
      ? { key: reason.key, params: reason.params, text: reason.text }
      : undefined;
    const common = { due: card.due, ...(detail ? { detail } : {}) };
    if (card.stage === 'received')
      items.push(
        item(
          'sales-order-confirm',
          card.record,
          'sales',
          { order, customer },
          `Confirm the order of ${customer}`,
          { due: card.due },
        ),
      );
    else if (card.severity === 'blocked')
      items.push(
        item(
          'sales-order-blocked',
          card.record,
          'purchasing',
          { order, customer },
          `Order ${order} is blocked`,
          { ...common, severity: 'problem' },
        ),
      );
    else if (card.severity === 'at_risk')
      items.push(
        item(
          'sales-order-at-risk',
          card.record,
          'sales',
          { order, customer },
          `Order ${order} is at risk`,
          { ...common, severity: 'warning' },
        ),
      );
  }
  for (const mail of mails?.items ?? []) {
    const summary = mail.analysis?.summary;
    items.push(
      item(
        'mail-new',
        { kind: 'mail', id: mail.id },
        mail.work?.role ?? 'administrator',
        { subject: mail.subject ?? '', from: mail.from ?? '' },
        `New mail: ${mail.subject ?? ''}`,
        {
          severity: mail.work?.priority === 'high' ? 'warning' : 'info',
          ...(summary
            ? {
                detail: {
                  key: 'task.mail-summary',
                  params: {},
                  text: summary,
                },
              }
            : {}),
          since: mail.created_at,
        },
      ),
    );
  }
  for (const invoice of invoices?.items ?? []) {
    const number = invoice.invoice?.number ?? '';
    const supplier = invoice.invoice?.seller?.name ?? '';
    const record = { kind: 'supplier-invoice', id: invoice.id, number };
    const due = invoice.invoice?.due_date;
    const params = { invoice: number, supplier };
    if (invoice.status === 'matched' || invoice.status === 'exception')
      items.push(
        item(
          'supplier-invoice-check',
          record,
          'purchasing',
          params,
          `Check invoice ${number} from ${supplier}`,
          {
            ...(due ? { due } : {}),
            severity: invoice.status === 'exception' ? 'warning' : 'info',
          },
        ),
      );
    else if (invoice.status === 'approved' && invoice.overdue)
      items.push(
        item(
          'supplier-invoice-overdue',
          record,
          'purchasing',
          params,
          `Invoice ${number} from ${supplier} is due for payment`,
          { ...(due ? { due } : {}), severity: 'problem' },
        ),
      );
  }
  const rank = { problem: 0, warning: 1, info: 2 };
  return items.sort(
    (a, b) =>
      rank[a.severity] - rank[b.severity] ||
      (a.due ?? '9999').localeCompare(b.due ?? '9999'),
  );
}

export function createTaskScenario({ shared, me, colleagues }) {
  const takeOvers = new Map();
  const absences = new Map();
  const today = () => new Date().toISOString().slice(0, 10);
  const away = (userId) => {
    if (!absences.has(userId)) return false;
    const until = absences.get(userId);
    return until === null || until >= today();
  };
  const present = (taken) => taken && !away(taken.id);

  function sections(sources) {
    const mine = [];
    const unowned = [];
    const others = [];
    const items = derive(sources);
    // The first exception invoice is the colleague's once it is known.
    const pending = takeOvers.get('pending-exception');
    if (pending) {
      takeOvers.delete('pending-exception');
      const exception = sources.invoices?.items?.find(
        (invoice) => invoice.status === 'exception',
      );
      if (exception)
        takeOvers.set(`supplier-invoice-check:${exception.id}`, pending);
    }
    // Take-overs of steps that were done meanwhile are forgotten.
    const open = new Set(items.map(({ id }) => id));
    for (const id of takeOvers.keys()) if (!open.has(id)) takeOvers.delete(id);
    for (const entry of items) {
      const isShared = shared && sharedAreas.has(entry.area);
      const taken = takeOvers.get(entry.id);
      const shown = {
        ...entry,
        shared: isShared,
        ...(isShared && present(taken) ? { taken_over_by: taken } : {}),
      };
      if (!isShared) mine.push(shown);
      else if (!present(taken)) unowned.push(shown);
      else if (taken.id === me.id) mine.push(shown);
      else others.push(shown);
    }
    return {
      mine,
      unowned,
      others,
      shared: [...mine, ...unowned, ...others].some((entry) => entry.shared),
      me: absence(me.id),
      incomplete: [],
    };
  }

  function absence(userId) {
    return away(userId)
      ? { absent: true, until: absences.get(userId) }
      : { absent: false, until: null };
  }

  function setAbsence(userId, body) {
    if (typeof body?.absent !== 'boolean')
      return { status: 422, json: { error: 'invalid_absence' } };
    const until = body.until ?? null;
    if (
      (!body.absent && until !== null) ||
      (until !== null &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until < today()))
    )
      return { status: 422, json: { error: 'invalid_until' } };
    if (body.absent) absences.set(userId, until);
    else absences.delete(userId);
    return { status: 200, json: absence(userId) };
  }

  if (shared) {
    const [first, second] = colleagues;
    const at = new Date(Date.now() - 3 * 3600_000).toISOString();
    // Jonas works on the order at risk, Mira on the exception invoice.
    takeOvers.set('sales-order-at-risk:00000000-0000-4000-8000-000000052105', {
      ...first,
      at,
    });
    takeOvers.set('sales-order-at-risk:00000000-0000-4000-8000-000000052108', {
      ...me,
      at,
    });
    takeOvers.set('pending-exception', { ...second, at });
  }

  return {
    /** Who took over the current step of a record, for boards and files. */
    assignee(record) {
      if (!shared) return undefined;
      for (const [id, taken] of takeOvers)
        if (id.endsWith(`:${record.id}`) && present(taken))
          return { id: taken.id, name: taken.name };
      return undefined;
    },
    handle(method, path, body, sources, actor) {
      if (path === '/v1/workspace/tasks' && method === 'GET') {
        return { status: 200, json: sections(sources()) };
      }
      const take = /^\/v1\/workspace\/tasks\/([^/]+)\/take-over$/.exec(path);
      if (take) {
        const id = decodeURIComponent(take[1]);
        const current = sections(sources());
        const found = [
          ...current.mine,
          ...current.unowned,
          ...current.others,
        ].find((entry) => entry.id === id);
        if (method === 'DELETE') {
          const taken = takeOvers.get(id);
          if (taken && taken.id !== actor.id)
            return { status: 403, json: { error: 'taken_over_by_someone' } };
          takeOvers.delete(id);
          return { status: 204 };
        }
        if (method !== 'POST') return null;
        if (!found) return { status: 404, json: { error: 'no_such_task' } };
        if (!found.shared)
          return { status: 409, json: { error: 'nothing_to_take_over' } };
        const taken = { ...me, at: new Date().toISOString() };
        takeOvers.set(id, taken);
        return { status: 200, json: { ...found, taken_over_by: taken } };
      }
      if (path === '/v1/workspace/absence') {
        if (method === 'GET') return { status: 200, json: absence(me.id) };
        if (method === 'PUT') {
          const result = setAbsence(me.id, body);
          return result.status === 200
            ? { status: 200, json: { ...result.json, user_id: me.id } }
            : result;
        }
      }
      if (path === '/v1/workspace/absences' && method === 'GET')
        return {
          status: 200,
          json: {
            items: [...absences.keys()]
              .filter(away)
              .map((user_id) => ({ user_id, until: absences.get(user_id) })),
          },
        };
      const admin = /^\/v1\/admin\/users\/([0-9a-f-]{36})\/absence$/.exec(path);
      if (admin && method === 'PUT') return setAbsence(admin[1], body);
      return null;
    },
  };
}
