import { Component, computed, inject, input } from '@angular/core';
import { Preferences } from './preferences';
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
};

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
  return { columns, rows, total: value['total'] };
}

@Component({
  selector: 'erp-assistant-table',
  template: `
    @let data = table();
    <div class="table-scroll" tabindex="0" [attr.aria-label]="caption()">
      <table>
        <caption class="sr-only">
          {{
            caption()
          }}
        </caption>
        <thead>
          <tr>
            @for (column of data.columns; track column.key) {
              <th scope="col" [class.end]="end(column)">
                {{ column.label }}
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of data.rows; track $index) {
            <tr>
              @for (column of data.columns; track column.key) {
                <td [class.end]="end(column)" dir="auto">
                  {{ text(row[$index]) }}
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
    @if (data.total > data.rows.length) {
      <p class="note">{{ shown() }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      margin-block: var(--space-3);
    }

    .table-scroll {
      max-block-size: 24rem;
      overflow: auto;
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius);
    }

    table {
      inline-size: 100%;
      border-collapse: collapse;
      font-size: 0.9rem;
    }

    th,
    td {
      padding: var(--space-1) var(--space-3);
      text-align: start;
      vertical-align: top;
      border-block-end: var(--border-width) solid var(--edge);
    }

    th {
      position: sticky;
      inset-block-start: 0;
      background: var(--nav);
      color: var(--muted);
      font-weight: 600;
      white-space: nowrap;
    }

    td {
      overflow-wrap: anywhere;
    }

    tbody tr:last-child td {
      border-block-end: 0;
    }

    .end {
      text-align: end;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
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
  protected readonly caption = computed(() =>
    this.preferences
      .t()('assistantTableCaption')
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
