import { Component, computed, inject, input } from '@angular/core';
import { LucideSearch } from '@lucide/angular';
import { parseArticleQuery } from './article-query';
import { Preferences } from './preferences';
import type { StockResult } from './stock-threshold-api';
import { TableScroll } from './table-scroll';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

@Component({
  selector: 'erp-stock-threshold-evidence',
  imports: [LucideSearch, TableScroll],
  template: `
    <section class="card" [attr.aria-labelledby]="headingId()">
      <h2 [id]="headingId()">{{ t()('stockAnswer') }}</h2>
      <dl class="entity-details">
        <dt>{{ t()('stockWarehouse') }}</dt>
        <dd>{{ warehouse() }}</dd>
        <dt>{{ t()('stockUnit') }}</dt>
        <dd>{{ t()('stockPieces') }}</dd>
        <dt>{{ t()('stockExclusiveThreshold') }}</dt>
        <dd>{{ numberFormat().format(+threshold()) }}</dd>
        @if (answer(); as result) {
          <dt>{{ t()('stockObservedAt') }}</dt>
          <dd>
            <time [attr.datetime]="result.observedAt">{{
              formatObservation(result.observedAt)
            }}</time>
          </dd>
        }
      </dl>
      @let result = answer();
      @if (result && result.rows.length) {
        <erp-table-scroll [labelledBy]="headingId()">
          <table [attr.aria-labelledby]="headingId()">
            <thead>
              <tr>
                <th scope="col">{{ t()('sku') }}</th>
                <th scope="col">{{ t()('stockRevision') }}</th>
                <th scope="col">{{ t()('stockAvailable') }}</th>
                <th scope="col">{{ t()('stockPhysical') }}</th>
                <th scope="col">{{ t()('stockHeld') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of result.rows; track row.sku + '/' + row.revision) {
                <tr>
                  <th scope="row">
                    {{ row.sku }}
                    @if (canLookUp(row.sku)) {
                      <button type="button" (click)="lookUp(row.sku)">
                        <svg lucideSearch aria-hidden="true"></svg>
                        {{ t()('stockLookUp') }} {{ row.sku }}
                      </button>
                    }
                  </th>
                  <td>{{ row.revision ?? t()('stockNoRevision') }}</td>
                  <td>{{ numberFormat().format(row.available) }}</td>
                  <td>
                    {{
                      row.onHand
                        ? numberFormat().format(row.onHand.physical)
                        : t()('stockNotEvidenced')
                    }}
                  </td>
                  <td>
                    {{
                      row.onHand
                        ? numberFormat().format(row.onHand.held)
                        : t()('stockNotEvidenced')
                    }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </erp-table-scroll>
      }
    </section>
  `,
  styles: `
    .entity-details {
      overflow-wrap: anywhere;
    }
  `,
})
export class StockThresholdEvidence {
  private readonly navigation = inject(WorkspaceGoalNavigation);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  readonly headingId = input.required<string>();
  readonly warehouse = input.required<string>();
  readonly threshold = input.required<string>();
  readonly evidenceCurrent = input<() => boolean>();
  readonly answer = input.required<Extract<
    StockResult,
    { kind: 'answer' }
  > | null>();
  private readonly dateFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'medium',
        timeStyle: 'long',
        timeZone: 'UTC',
      }),
  );
  protected readonly numberFormat = computed(
    () => new Intl.NumberFormat(this.preferences.locale()),
  );

  protected formatObservation(timestamp: string) {
    return this.dateFormat().format(Date.parse(timestamp));
  }

  protected canLookUp(sku: string) {
    return (
      this.navigation.hasDestination('article') &&
      parseArticleQuery(sku) !== null
    );
  }

  protected lookUp(sku: string) {
    if (this.evidenceCurrent()?.() === false) return;
    const filter = parseArticleQuery(sku);
    const answer = this.answer();
    if (answer && Date.now() < answer.expiresAt && filter)
      void this.navigation.open({ kind: 'article', filter });
  }
}
