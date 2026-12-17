import { Component, computed, inject, input } from '@angular/core';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { Preferences } from './preferences';
import {
  deliveryDifference,
  formatDate,
  formatDecimal,
  formatQuantity,
} from './values';
import type { SupplierComparison } from './workspace-proposal-api';

// Keep every decimal place, including price changes below one cent.
function difference(before: string, after: string) {
  const [a, left = ''] = before.split('.');
  const [b, right = ''] = after.split('.');
  const scale = Math.max(left.length, right.length);
  const delta =
    BigInt(b + right.padEnd(scale, '0')) - BigInt(a + left.padEnd(scale, '0'));
  const digits = (delta < 0n ? -delta : delta)
    .toString()
    .padStart(scale + 1, '0');
  return {
    sign: delta === 0n ? '' : delta < 0n ? '−' : '+',
    magnitude: scale
      ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}`
      : digits,
  };
}

@Component({
  selector: 'erp-supplier-terms-table',
  imports: [HlmTableImports],
  template: `
    <table
      hlmTable
      [attr.aria-label]="
        t()('assistantSupplierItem') + ': ' + comparison().item
      "
    >
      <thead hlmTHead class="bg-muted">
        <tr hlmTr>
          <th hlmTh scope="col">
            <bdi>{{ comparison().item }}</bdi>
          </th>
          <th hlmTh scope="col">{{ t()('assistantOrderedTerms') }}</th>
          <th hlmTh scope="col">{{ t()('assistantConfirmedTerms') }}</th>
          <th hlmTh scope="col">{{ t()('assistantDifference') }}</th>
        </tr>
      </thead>
      <tbody hlmTBody>
        @for (row of rows(); track row.label) {
          <tr hlmTr>
            <th hlmTh scope="row">{{ row.label }}</th>
            <td hlmTd>{{ row.ordered }}</td>
            <td hlmTd>{{ row.confirmed }}</td>
            <td hlmTd [attr.data-tone]="row.tone">{{ row.change }}</td>
          </tr>
        }
      </tbody>
    </table>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
      margin-block: var(--space-2);
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius);
      overflow: clip;
    }
    table {
      table-layout: fixed;
      font-size: inherit;
      font-variant-numeric: tabular-nums;
    }
    th,
    td {
      height: auto;
      padding: var(--space-1) var(--space-3);
      white-space: normal;
      overflow-wrap: anywhere;
      text-align: end;
    }
    th:first-child {
      text-align: start;
    }
    thead th:first-child,
    [data-tone] {
      font-weight: 600;
    }
    [data-tone='success'] {
      color: var(--success);
    }
    [data-tone='error'] {
      color: var(--error);
    }
    [data-tone='warning'] {
      color: var(--warning);
    }

    @container (max-width: 36rem) {
      table,
      thead,
      tbody {
        display: block;
      }
      tr {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        align-items: baseline;
        padding: var(--space-1) var(--space-2);
      }
      th,
      td {
        padding: var(--space-1) 0;
      }
      thead th:first-child {
        grid-column: 1 / -1;
      }
      thead th:last-child {
        position: absolute;
        clip-path: inset(50%);
      }
      :is(td, th):nth-child(2) {
        text-align: start;
      }
      td:last-child {
        grid-column: 2;
        grid-row: 1;
      }
    }
  `,
})
export class SupplierTermsTable {
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  readonly comparison = input.required<SupplierComparison>();

  protected readonly rows = computed(() => {
    const { ordered, confirmed } = this.comparison();
    const { unit, currency, per } = ordered;
    const locale = this.preferences.locale();
    const t = this.t();
    const quantity = (value: string) =>
      formatQuantity(
        locale,
        value,
        unit === 'EA'
          ? t(value === '1' ? 'assistantPiece' : 'assistantPieces')
          : unit,
      );
    const price = (value: string) => {
      const amount = formatDecimal(locale, value, { min: 2 });
      if (currency !== 'EUR') return `${currency}\u00a0${amount}`;
      return locale === 'de' ? `${amount}\u00a0€` : `€${amount}`;
    };
    const count = difference(ordered.quantity, confirmed.quantity);
    const cost = difference(ordered.price, confirmed.price);
    return [
      {
        label: t('assistantFactDeliveryDate'),
        ordered: formatDate(locale, ordered.date),
        confirmed: formatDate(locale, confirmed.date),
        change: deliveryDifference(ordered.date, confirmed.date, locale, t),
        tone: confirmed.date > ordered.date ? 'error' : 'success',
      },
      {
        label: t('assistantFactQuantity'),
        ordered: quantity(ordered.quantity),
        confirmed: quantity(confirmed.quantity),
        change: count.sign
          ? count.sign + quantity(count.magnitude)
          : t('importStatusUnchanged'),
        tone: count.sign === '+' ? 'warning' : count.sign ? 'error' : 'success',
      },
      {
        label:
          unit === 'EA' && per === '1'
            ? t('assistantFactUnitPrice')
            : t('assistantPricePer').replace('{basis}', quantity(per)),
        ordered: price(ordered.price),
        confirmed: price(confirmed.price),
        change: cost.sign
          ? cost.sign + price(cost.magnitude)
          : t('importStatusUnchanged'),
        tone: cost.sign === '+' ? 'error' : 'success',
      },
    ];
  });
}
