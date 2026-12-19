import type { ActionName } from './action-icon';
import { inboundMailRoute } from './mail-api';
import { mailRecordLink } from './mail-work-links';
import {
  ownerRead,
  ownerRequest,
  ownerWrite,
  type OwnerRead,
  type OwnerWrite,
} from './owner-client';
import type { OwnerText } from './record-file-api';
import { salesOrdersRoute } from './sales-api';
import { salesOrderFileSegment } from './sales-order-flow';

// "Meine Aufgaben" (erp4us#826, Registry registry-workspace-tasks-v1): open
// steps derived from the owners' lists, owned by an area (a role). A person
// may take an item over; it stays visible to the area. Doing the step in the
// system closes the item, so the list has no "done" button.
export const tasksPath = '/v1/workspace/tasks';
export const absencePath = '/v1/workspace/absence';

export type TaskSeverity = 'info' | 'warning' | 'problem';

export interface TaskRecord {
  readonly kind: string;
  readonly id: string;
  readonly number?: string;
}

export interface WorkTask {
  readonly id: string;
  readonly kind: string;
  readonly record: TaskRecord;
  readonly area: string;
  readonly title: OwnerText;
  readonly detail?: OwnerText;
  readonly due?: string;
  readonly severity: TaskSeverity;
  readonly takenOverBy?: { readonly id: string; readonly name?: string };
  /** More than one present person works this area. */
  readonly shared: boolean;
}

export interface Absence {
  readonly absent: boolean;
  /** Inclusive last day, or null for open-ended. */
  readonly until: string | null;
}

export interface TaskList {
  readonly mine: readonly WorkTask[];
  readonly unowned: readonly WorkTask[];
  readonly others: readonly WorkTask[];
  readonly shared: boolean;
  readonly me: Absence;
  readonly incomplete: readonly string[];
}

/** The task-list sources the Today counts would repeat (erp4us#826). */
export const taskSources = [
  'mail',
  'quotations',
  'orders',
  'purchase-orders',
  'supplier-invoices',
  'sales-invoices',
] as const;
export type TaskSource = (typeof taskSources)[number];

const day = /^\d{4}-\d{2}-\d{2}$/;

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function ownerText(value: unknown): OwnerText | null {
  if (!object(value)) return null;
  const { key, params, text } = value;
  if (typeof key !== 'string' || typeof text !== 'string' || !object(params))
    return null;
  const values: Record<string, string> = {};
  for (const [name, param] of Object.entries(params)) {
    if (typeof param !== 'string') return null;
    values[name] = param;
  }
  return { key, params: values, text };
}

function decodeTask(value: unknown): WorkTask | null {
  if (!object(value)) return null;
  const { id, kind, record, area, title, detail, due, severity, shared } =
    value;
  const taken = value['taken_over_by'];
  if (
    typeof id !== 'string' ||
    typeof kind !== 'string' ||
    typeof area !== 'string' ||
    !object(record) ||
    typeof record['kind'] !== 'string' ||
    typeof record['id'] !== 'string' ||
    (record['number'] !== undefined && typeof record['number'] !== 'string') ||
    (severity !== 'info' && severity !== 'warning' && severity !== 'problem') ||
    typeof shared !== 'boolean' ||
    (due !== undefined && (typeof due !== 'string' || !day.test(due))) ||
    (taken !== undefined &&
      (!object(taken) ||
        typeof taken['id'] !== 'string' ||
        (taken['name'] !== undefined && typeof taken['name'] !== 'string')))
  )
    return null;
  const heading = ownerText(title);
  const line = detail === undefined ? undefined : ownerText(detail);
  if (!heading || line === null) return null;
  return {
    id,
    kind,
    record: {
      kind: record['kind'],
      id: record['id'],
      ...(typeof record['number'] === 'string' && record['number']
        ? { number: record['number'] }
        : {}),
    },
    area,
    title: heading,
    ...(line ? { detail: line } : {}),
    ...(due ? { due } : {}),
    severity,
    ...(taken
      ? {
          takenOverBy: {
            id: taken['id'] as string,
            ...(typeof taken['name'] === 'string' && taken['name']
              ? { name: taken['name'] }
              : {}),
          },
        }
      : {}),
    shared,
  };
}

export function decodeAbsence(value: unknown): Absence | null {
  if (!object(value) || typeof value['absent'] !== 'boolean') return null;
  const until = value['until'];
  if (until !== null && (typeof until !== 'string' || !day.test(until)))
    return null;
  return { absent: value['absent'], until };
}

function tasks(value: unknown): WorkTask[] | null {
  if (!Array.isArray(value)) return null;
  const items: WorkTask[] = [];
  for (const entry of value) {
    const task = decodeTask(entry);
    if (!task) return null;
    items.push(task);
  }
  return items;
}

export function decodeTaskList(body: unknown): TaskList | null {
  if (!object(body) || typeof body['shared'] !== 'boolean') return null;
  const mine = tasks(body['mine']);
  const unowned = tasks(body['unowned']);
  const others = tasks(body['others']);
  const me = decodeAbsence(body['me']);
  const incomplete = body['incomplete'];
  if (
    !mine ||
    !unowned ||
    !others ||
    !me ||
    !Array.isArray(incomplete) ||
    !incomplete.every((entry) => typeof entry === 'string')
  )
    return null;
  return {
    mine,
    unowned,
    others,
    shared: body['shared'],
    me,
    incomplete: incomplete as string[],
  };
}

interface Call {
  headers: Record<string, string>;
  signal: AbortSignal;
}

export function readTasks(call: Call): Promise<OwnerRead<TaskList>> {
  return ownerRead(
    tasksPath,
    { ...call, credentials: 'omit', limit: 1048576, timeout: 20000 },
    decodeTaskList,
  );
}

const takeOverPath = (id: string) =>
  `${tasksPath}/${encodeURIComponent(id)}/take-over`;

export function takeOverTask(
  id: string,
  call: Call,
): Promise<OwnerWrite<WorkTask>> {
  return ownerWrite(
    takeOverPath(id),
    undefined,
    { ...call, method: 'POST', credentials: 'omit' },
    decodeTask,
  );
}

/** Back to the area. 204 is the only success. */
export async function releaseTask(
  id: string,
  call: Call,
): Promise<OwnerWrite<true>> {
  try {
    const response = await ownerRequest(takeOverPath(id), {
      ...call,
      method: 'DELETE',
      credentials: 'omit',
    });
    void response.body?.cancel().catch(() => undefined);
    if (response.ok) return { kind: 'ok', value: true };
    return {
      kind:
        response.status === 401 || response.status === 403
          ? 'denied'
          : response.status === 404
            ? 'missing'
            : 'unknown',
    };
  } catch {
    return { kind: 'unknown' };
  }
}

/** Mark oneself (or, with `userId`, a member as administrator) absent or
 * back. `until` is the inclusive last day. */
export function saveAbsence(
  change: { absent: boolean; until?: string | null },
  call: Call,
  userId?: string,
): Promise<OwnerWrite<Absence>> {
  return ownerWrite(
    userId
      ? `/v1/admin/users/${encodeURIComponent(userId)}/absence`
      : absencePath,
    change.absent ? { absent: true, until: change.until ?? null } : change,
    { ...call, method: 'PUT', credentials: 'omit' },
    decodeAbsence,
  );
}

/** Who is absent today, for the user administration. */
export function readAbsences(
  call: Call,
): Promise<OwnerRead<ReadonlyMap<string, string | null>>> {
  return ownerRead(
    '/v1/workspace/absences',
    { ...call, credentials: 'omit' },
    (body) => {
      if (!object(body) || !Array.isArray(body['items'])) return null;
      const absent = new Map<string, string | null>();
      for (const item of body['items'] as unknown[]) {
        if (!object(item) || typeof item['user_id'] !== 'string') return null;
        const until = item['until'];
        if (until !== null && (typeof until !== 'string' || !day.test(until)))
          return null;
        absent.set(item['user_id'].toLowerCase(), until);
      }
      return absent;
    },
  );
}

const icons: Record<string, ActionName> = {
  'mail-new': 'mail',
  'quotation-issue': 'file',
  'quotation-convert': 'file',
  'sales-order-confirm': 'confirm',
  'sales-order-blocked': 'stop',
  'sales-order-at-risk': 'warning',
  'purchase-order-unconfirmed': 'waiting',
  'purchase-order-overdue': 'late',
  'goods-receipt-expected': 'receive',
  'supplier-invoice-check': 'review',
  'supplier-invoice-overdue': 'payment',
  'sales-invoice-overdue': 'invoice',
  'assistant-proposal': 'prepare',
};

/** The icon of a step; a new kind shows a neutral one. */
export function taskIcon(kind: string): ActionName {
  return icons[kind] ?? 'info';
}

/** Where the item's record opens: orders open their file, mail its
 * conversation, others their page. Unknown kinds stay unlinked. */
export function taskLink(
  record: TaskRecord,
  scope: Record<string, string> | null | undefined,
): { route: string[]; queryParams: Record<string, string> } | null {
  if (!scope) return null;
  if (record.kind === 'sales-order')
    return {
      route: [salesOrdersRoute, record.id, salesOrderFileSegment],
      queryParams: scope,
    };
  if (record.kind === 'mail')
    return { route: [inboundMailRoute, record.id], queryParams: scope };
  return mailRecordLink({ ...record, number: record.number ?? null }, scope);
}
