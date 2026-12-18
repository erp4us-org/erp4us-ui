import { Component, computed, inject, input } from '@angular/core';
import { Preferences } from './preferences';
import { purchaseDirectoryRoute } from './purchase-directory-api';
import { RecordList, RecordCell } from './record-list';
import { salesOrdersRoute } from './sales-api';
import { salesInvoicesRoute } from './sales-invoice-api';
import { salesQuotationsRoute } from './sales-quotation-api';
import { supplierInvoicesRoute } from './supplier-invoice-api';
import {
  formatDate,
  formatDecimal,
  formatQuantity,
  formatUnitPrice,
  formatMoney,
} from './values';

// A typed result the assistant read with an owner's tool (erp4us#725):
// columns with a type, rows keyed by column, and how many matched in all.
type ColumnType = 'text' | 'number' | 'money' | 'quantity' | 'date' | 'id';
export type AnswerColumn = { key: string; label: string; type: ColumnType };
type Cell =
  | null
  | { kind: 'text'; text: string }
  | { kind: 'number'; value: string }
  | { kind: 'money'; amount: string; currency: string; per: Quantity | null }
  | ({ kind: 'quantity' } & Quantity)
  | { kind: 'date'; date: string };
type Quantity = { value: string; unit: string };
export type AnswerTable = {
  columns: AnswerColumn[];
  rows: Cell[][];
  total: number;
  // The owner's record kind (`quotation`, `article`, …) and service.
  kind: string | null;
  service: string | null;
};

// Lists the whole result can be browsed in, by the table's record kind.
// Registry sends no route; a kind without a list here gets no link.
const listRoutes: Readonly<Record<string, string | undefined>> = {
  quotation: salesQuotationsRoute,
  sales_quotation: salesQuotationsRoute,
  order: salesOrdersRoute,
  sales_order: salesOrdersRoute,
  purchase_order: purchaseDirectoryRoute,
  purchase_line: purchaseDirectoryRoute,
  article: '/products',
  supplier_invoice: supplierInvoicesRoute,
  sales_invoice: salesInvoicesRoute,
  procurement_invoice: supplierInvoicesRoute,
};

/** "N more" for a result with more rows than shown, with the list that
 * holds them; null when nothing is left out or no list fits the kind. */
export function moreRows(
  table: AnswerTable,
  answer: string | null,
): { count: number; route: string } | null {
  // Sales and Procurement both call their records `invoice`.
  const kind =
    table.kind === 'invoice' && table.service
      ? `${table.service}_invoice`
      : table.kind;
  const route =
    kind && Object.hasOwn(listRoutes, kind) ? listRoutes[kind] : undefined;
  if (!route) return null;
  const hidden = table.total - table.rows.length;
  const named = /(?:^|[\s,;])(\d{1,7}) (?:weitere|more)\b/u.exec(answer ?? '');
  const count = hidden > 0 ? hidden : named ? Number(named[1]) : 0;
  return count > 0 ? { count, route } : null;
}

const types = new Set<string>([
  'text',
  'number',
  'money',
  'quantity',
  'date',
  'id',
]);
const decimal = /^-?(?:0|[1-9][0-9]{0,17})(?:\.[0-9]{1,6})?$/;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function quantity(value: unknown): Quantity | null {
  return record(value) &&
    typeof value['value'] === 'string' &&
    decimal.test(value['value']) &&
    typeof value['unit'] === 'string' &&
    /^[A-Z][A-Z0-9_-]{0,15}$/.test(value['unit'])
    ? { value: value['value'], unit: value['unit'] }
    : null;
}

// undefined: the cell does not fit its column, so the table is not shown.
function cell(type: ColumnType, value: unknown): Cell | undefined {
  if (value === undefined || value === null) return null;
  switch (type) {
    case 'text':
    case 'id':
      return typeof value === 'string' && value.length <= 400
        ? { kind: 'text', text: value }
        : typeof value === 'number' && Number.isFinite(value)
          ? { kind: 'text', text: String(value) }
          : undefined;
    case 'number':
      return typeof value === 'number' && Number.isFinite(value)
        ? { kind: 'number', value: String(value) }
        : typeof value === 'string' && decimal.test(value)
          ? { kind: 'number', value }
          : undefined;
    case 'money': {
      if (
        !record(value) ||
        typeof value['amount'] !== 'string' ||
        !decimal.test(value['amount']) ||
        typeof value['currency'] !== 'string' ||
        !/^[A-Z]{3}$/.test(value['currency'])
      )
        return undefined;
      const per = value['per'] === undefined ? null : quantity(value['per']);
      if (value['per'] !== undefined && !per) return undefined;
      return {
        kind: 'money',
        amount: value['amount'],
        currency: value['currency'],
        per,
      };
    }
    case 'quantity': {
      const parsed = quantity(value);
      return parsed ? { kind: 'quantity', ...parsed } : undefined;
    }
    case 'date':
      return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
        ? { kind: 'date', date: value }
        : undefined;
  }
}

/** The table, null when there is none, or 'invalid'. */
export function decodeAnswerTable(
  value: unknown,
): AnswerTable | null | 'invalid' {
  if (value === undefined || value === null) return null;
  if (
    !record(value) ||
    !Array.isArray(value['columns']) ||
    !Array.isArray(value['rows']) ||
    typeof value['total'] !== 'number' ||
    !Number.isInteger(value['total']) ||
    value['total'] < value['rows'].length ||
    value['columns'].length === 0 ||
    value['columns'].length > 12 ||
    value['rows'].length > 200
  )
    return 'invalid';
  const columns: AnswerColumn[] = [];
  for (const column of value['columns'] as unknown[]) {
    if (
      !record(column) ||
      typeof column['key'] !== 'string' ||
      typeof column['label'] !== 'string' ||
      !column['label'].trim() ||
      typeof column['type'] !== 'string' ||
      !types.has(column['type']) ||
      columns.some(({ key }) => key === column['key'])
    )
      return 'invalid';
    columns.push({
      key: column['key'],
      label: column['label'],
      type: column['type'] as ColumnType,
    });
  }
  const rows: Cell[][] = [];
  for (const row of value['rows'] as unknown[]) {
    if (!record(row)) return 'invalid';
    const cells = columns.map(({ key, type }) => cell(type, row[key]));
    if (cells.includes(undefined)) return 'invalid';
    rows.push(cells as Cell[]);
  }
  const query = value['query'];
  const text = (entry: unknown) =>
    typeof entry === 'string' && /^[a-z][a-z_-]{0,63}$/.test(entry)
      ? entry
      : null;
  return {
    columns,
    rows,
    total: value['total'],
    kind: text(value['kind']),
    service: record(query) ? text(query['service']) : null,
  };
}

@Component({
  selector: 'erp-assistant-table',
  imports: [RecordList, RecordCell],
  template: `
    @let data = table();
    <erp-record-list
      [caption]="caption()"
      [hideCaption]="true"
      [emptyText]="caption()"
      [rows]="data.rows"
      [columns]="columns()"
      [pageOnly]="data.total > data.rows.length"
    >
      @for (column of columns(); track column.key; let i = $index) {
        <ng-template [erpCell]="column.key" [erpCellOf]="data.rows" let-row>
          <bdi>{{ text(row[i]) }}</bdi>
        </ng-template>
      }
    </erp-record-list>
    @if (data.total > data.rows.length) {
      <p class="note">{{ shown() }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      margin-block: var(--space-3);
      --list-max-height: 24rem;
      --list-heading-position: sticky;
    }

    .note {
      margin: var(--space-1) 0 0;
      color: var(--muted);
      font-size: 0.85rem;
    }
  `,
})
export class AssistantTable {
  private readonly preferences = inject(Preferences);
  readonly table = input.required<AnswerTable>();
  protected readonly columns = computed(() =>
    this.table().columns.map((column, index) => ({
      key: `result-${index}`,
      label: column.label,
      numeric: this.end(column),
      sort: (row: Cell[]) => this.sortValue(row[index]),
    })),
  );
  private sortValue(cell: Cell) {
    if (!cell) return null;
    switch (cell.kind) {
      case 'date':
        return cell.date;
      case 'money':
        return Number(cell.amount);
      case 'text':
        return cell.text;
      default:
        return Number(cell.value);
    }
  }
  protected readonly caption = computed(() =>
    this.preferences
      .t()(
        this.table().rows.length === 1
          ? 'assistantTableSingle'
          : 'assistantTableCaption',
      )
      .replace('{count}', String(this.table().rows.length)),
  );
  protected readonly shown = computed(() =>
    this.preferences
      .t()('assistantTableShown')
      .replace('{shown}', String(this.table().rows.length))
      .replace('{total}', String(this.table().total)),
  );

  protected end(column: AnswerColumn) {
    return (
      column.type === 'number' ||
      column.type === 'money' ||
      column.type === 'quantity'
    );
  }

  protected text(value: Cell): string {
    const locale = this.preferences.locale();
    if (!value) return '';
    switch (value.kind) {
      case 'text':
        return value.text;
      case 'number':
        return formatDecimal(locale, value.value);
      case 'money':
        return value.per
          ? formatUnitPrice(
              locale,
              value.amount,
              value.per.value,
              value.per.unit,
              value.currency,
            )
          : formatMoney(locale, value.amount, value.currency);
      case 'quantity':
        return formatQuantity(locale, value.value, value.unit);
      case 'date':
        return formatDate(locale, value.date);
    }
  }
}
