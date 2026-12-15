import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  contentChildren,
  Directive,
  inject,
  input,
  signal,
  TemplateRef,
} from '@angular/core';
import { RouterLink, type Params } from '@angular/router';
import { LucideArrowDown, LucideArrowUp } from '@lucide/angular';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { Preferences } from './preferences';
import { TableScroll } from './table-scroll';
import { Feedback } from './ui';

export interface RecordLink {
  readonly route: readonly string[];
  readonly queryParams?: Params;
}

/** One column of a record list. Text comes from `value`; a column with an
 * `erpCell` template of the same key renders that template instead. */
export interface RecordColumn<T> {
  readonly key: string;
  readonly label: string;
  readonly value?: (row: T) => string;
  /** The cell opens this record. */
  readonly link?: (row: T) => RecordLink | null;
  /** Sort by this column; strings compare in reading order, numbers by size. */
  readonly sort?: (row: T) => string | number;
  /** The cell names the row (a row header). */
  readonly header?: boolean;
  /** Figures align at the end. */
  readonly numeric?: boolean;
  /** Only shown to screen readers in the header (e.g. an actions column). */
  readonly hiddenLabel?: boolean;
}

/** A page's own cell, e.g. a status label or an action:
 * `<ng-template erpCell="status" let-row>…</ng-template>` */
@Directive({ selector: 'ng-template[erpCell]' })
export class RecordCell {
  readonly key = input.required<string>({ alias: 'erpCell' });
  readonly template = inject(TemplateRef);
}

type Sort = { key: string; direction: 'ascending' | 'descending' };

/** Records as a table on wide screens and as cards on a phone, with
 * loading, empty and error states, sortable columns, a filter slot and
 * arrow-key movement between rows. */
@Component({
  selector: 'erp-record-list',
  imports: [
    Feedback,
    HlmTableImports,
    LucideArrowDown,
    LucideArrowUp,
    NgTemplateOutlet,
    RouterLink,
    TableScroll,
  ],
  template: `
    <ng-content select="[recordFilters]" />
    @if (error()) {
      <erp-feedback [message]="error()" tone="error" />
    } @else if (rows() === null) {
      <div class="loading" role="status">
        <span class="sr-only">{{ loadingText() || t()('busy') }}</span>
        @for (row of placeholders; track row) {
          <div
            class="placeholder"
            aria-hidden="true"
            [style.--columns]="columns().length"
          >
            @for (column of columns(); track column.key) {
              <span [class.numeric]="column.numeric"></span>
            }
          </div>
        }
      </div>
    } @else if (!rows()!.length) {
      <p class="state">{{ emptyText() }}</p>
    } @else {
      <erp-table-scroll [labelledBy]="captionId">
        <table hlmTable (keydown)="move($event)">
          <caption
            class="mb-2 caption-top text-start text-sm font-medium"
            [id]="captionId"
            [class.sr-only]="hideCaption()"
          >
            {{
              caption()
            }}
          </caption>
          <thead hlmTHead>
            <tr hlmTr>
              @for (column of columns(); track column.key) {
                <th
                  hlmTh
                  scope="col"
                  [class.numeric]="column.numeric"
                  [attr.aria-sort]="ariaSort(column)"
                >
                  @if (column.sort) {
                    <button
                      type="button"
                      class="sort"
                      (click)="sortBy(column.key)"
                    >
                      {{ column.label }}
                      @if (sort()?.key === column.key) {
                        @if (sort()!.direction === 'ascending') {
                          <svg lucideArrowUp aria-hidden="true"></svg>
                        } @else {
                          <svg lucideArrowDown aria-hidden="true"></svg>
                        }
                      }
                    </button>
                  } @else if (column.hiddenLabel) {
                    <span class="sr-only">{{ column.label }}</span>
                  } @else {
                    {{ column.label }}
                  }
                </th>
              }
            </tr>
          </thead>
          <tbody hlmTBody>
            @for (row of sorted(); track key()(row)) {
              <tr hlmTr>
                @for (column of columns(); track column.key) {
                  @if (column.header) {
                    <th
                      hlmTh
                      scope="row"
                      [attr.data-label]="column.label"
                      [class.numeric]="column.numeric"
                    >
                      <ng-container
                        [ngTemplateOutlet]="cell"
                        [ngTemplateOutletContext]="{ row, column }"
                      />
                    </th>
                  } @else {
                    <td
                      hlmTd
                      [attr.data-label]="
                        column.hiddenLabel ? null : column.label
                      "
                      [class.numeric]="column.numeric"
                    >
                      <ng-container
                        [ngTemplateOutlet]="cell"
                        [ngTemplateOutletContext]="{ row, column }"
                      />
                    </td>
                  }
                }
              </tr>
            }
          </tbody>
        </table>
      </erp-table-scroll>
    }
    <ng-template #cell let-row="row" let-column="column">
      <span class="value">
        <ng-container
          [ngTemplateOutlet]="content"
          [ngTemplateOutletContext]="{ row, column }"
        />
      </span>
    </ng-template>
    <ng-template #content let-row="row" let-column="column">
      @let custom = templates().get(column.key);
      @if (custom) {
        <ng-container
          [ngTemplateOutlet]="custom"
          [ngTemplateOutletContext]="{ $implicit: row }"
        />
      } @else if (column.link?.(row); as target) {
        <a [routerLink]="target.route" [queryParams]="target.queryParams">{{
          column.value?.(row)
        }}</a>
      } @else {
        {{ column.value?.(row) }}
      }
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
      /* Words wrap whole; a page's overflow-wrap: anywhere must not squeeze
         columns down to single letters. */
      overflow-wrap: break-word;
    }
    .state {
      color: var(--muted);
    }
    /* Loading keeps the list's shape: three quiet rows, cards on a phone. */
    .placeholder {
      display: grid;
      grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
      gap: var(--space-3);
      padding: var(--space-3) var(--space-2);
      border-block-end: var(--border-width) solid var(--edge);
    }
    .placeholder > span {
      block-size: 0.8rem;
      inline-size: 70%;
      border-radius: var(--radius);
      background: var(--edge);
    }
    .placeholder > .numeric {
      justify-self: end;
      inline-size: 45%;
    }
    @media (prefers-reduced-motion: no-preference) {
      .placeholder > span {
        animation: pulse 1.4s ease-in-out infinite alternate;
      }
    }
    @keyframes pulse {
      to {
        opacity: 0.4;
      }
    }
    /* Text wraps whole words; numbers and the row header stay on one line. */
    td {
      white-space: normal;
    }
    .numeric {
      text-align: end;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    /* Record numbers and amounts stay on one line; the table scrolls. A
       page's own cell template renders outside this component's styles. */
    th[scope='row'] > .value > ::ng-deep a {
      white-space: nowrap;
    }
    th > .sort {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      font-weight: 600;
      color: inherit;
    }
    .sort svg {
      inline-size: 0.9rem;
      block-size: 0.9rem;
    }
    /* A phone shows each record as a card: the row header first, then one
       labelled line per value. */
    @container (max-width: 34rem) {
      .placeholder {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-2);
        margin-block-end: var(--space-2);
        border: var(--border-width) solid var(--edge);
        border-radius: var(--radius);
      }
      .placeholder > span:nth-child(n + 4) {
        display: none;
      }
      .placeholder > .numeric {
        justify-self: start;
      }
      table,
      tbody,
      tr,
      :is(td, th) {
        display: block;
      }
      thead {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }
      tr {
        padding: var(--space-3);
        margin-block-end: var(--space-2);
        border: var(--border-width) solid var(--edge);
        border-radius: var(--radius);
        background: var(--surface);
      }
      tr:focus-within {
        border-color: var(--accent);
      }
      :is(td, th) {
        display: grid;
        grid-template-columns: minmax(6rem, 40%) minmax(0, 1fr);
        gap: var(--space-2);
        padding: var(--space-1) 0;
        border: 0;
        text-align: start;
        white-space: normal;
      }
      /* A card leaves out a line with nothing in it (e.g. no follow-up). */
      td:has(> .value:empty) {
        display: none;
      }
      th[scope='row'],
      th[scope='row'] > .value > ::ng-deep a {
        white-space: normal;
      }
      th[scope='row'] {
        display: block;
        font-size: 1.05rem;
        padding-block-end: var(--space-2);
      }
      .value {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-1);
        min-inline-size: 0;
      }
      td[data-label]::before {
        content: attr(data-label);
        color: var(--muted);
      }
      .numeric {
        text-align: start;
      }
    }
  `,
})
export class RecordList<T> {
  readonly caption = input.required<string>();
  readonly hideCaption = input(false);
  readonly columns = input.required<readonly RecordColumn<T>[]>();
  /** `null` while loading. */
  readonly rows = input.required<readonly T[] | null>();
  readonly key = input.required<(row: T) => string>();
  readonly loadingText = input('');
  readonly emptyText = input('');
  readonly error = input('');

  protected readonly t = inject(Preferences).t;
  protected readonly placeholders = [1, 2, 3];
  private static lists = 0;
  protected readonly captionId = `record-list-${++RecordList.lists}`;
  protected readonly sort = signal<Sort | null>(null);
  private readonly cells = contentChildren(RecordCell);
  protected readonly templates = computed(
    () => new Map(this.cells().map((cell) => [cell.key(), cell.template])),
  );

  protected readonly sorted = computed(() => {
    const rows = this.rows() ?? [];
    const sort = this.sort();
    const by = sort && this.columns().find((c) => c.key === sort.key)?.sort;
    if (!sort || !by) return rows;
    const sign = sort.direction === 'ascending' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const x = by(a),
        y = by(b);
      return (
        sign *
        (typeof x === 'number' && typeof y === 'number'
          ? x - y
          : String(x).localeCompare(String(y), undefined, { numeric: true }))
      );
    });
  });

  protected ariaSort(column: RecordColumn<T>) {
    const sort = this.sort();
    return !column.sort
      ? null
      : sort?.key === column.key
        ? sort.direction
        : 'none';
  }

  protected sortBy(key: string) {
    const current = this.sort();
    this.sort.set({
      key,
      direction:
        current?.key === key && current.direction === 'ascending'
          ? 'descending'
          : 'ascending',
    });
  }

  /** Up and down move between rows to the same column's control. */
  protected move(event: KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const target = event.target as HTMLElement;
    const cell = target.closest('td, th');
    const row = cell?.parentElement;
    if (!cell || !(row instanceof HTMLTableRowElement) || !row.parentElement)
      return;
    if (row.parentElement.tagName !== 'TBODY') return;
    const next =
      event.key === 'ArrowDown'
        ? row.nextElementSibling
        : row.previousElementSibling;
    const index = [...row.children].indexOf(cell);
    const control = next?.children[index]?.querySelector<HTMLElement>(
      'a[href], button:not(:disabled)',
    );
    if (!control) return;
    event.preventDefault();
    control.focus();
  }
}
