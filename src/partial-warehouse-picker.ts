import {
  Component,
  computed,
  input,
  output,
  resource,
  signal,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideRefreshCw,
} from '@lucide/angular';
import { Feedback } from './ui';
import { inject } from '@angular/core';
import { Preferences } from './preferences';
import {
  decodeWarehousePage,
  warehouseRequest,
  warehousesPath,
  type Warehouse,
} from './warehouse-api';

@Component({
  selector: 'erp-partial-warehouse-picker',
  imports: [
    HlmButtonImports,
    Feedback,
    LucideArrowLeft,
    LucideArrowRight,
    LucideRefreshCw,
  ],
  template: `
    @if (page.isLoading()) {
      <erp-feedback [message]="t()('busy')" />
    } @else if (page.value(); as result) {
      @if (result.kind === 'ok') {
        <label>
          {{ label() }}
          <select [disabled]="disabled()" (change)="choose($event)">
            <option value="">{{ t()('admissionChoose') }}</option>
            @for (warehouse of choices(); track warehouse.id) {
              <option
                [value]="warehouse.id"
                [selected]="warehouse.id === selection()"
              >
                {{ warehouse.code }} · {{ warehouse.name }}
              </option>
            }
          </select>
        </label>
        @if (history().length > 1 || result.value.next_after) {
          <div class="mt-3 flex flex-wrap items-center gap-2">
            @if (history().length > 1) {
              <button
                hlmBtn
                variant="outline"
                type="button"
                [disabled]="disabled()"
                (click)="move(null)"
              >
                <svg lucideArrowLeft aria-hidden="true"></svg
                >{{ t()('warehousePrevious') }}
              </button>
            }
            @if (result.value.next_after; as next) {
              <button
                hlmBtn
                variant="outline"
                type="button"
                [disabled]="disabled()"
                (click)="move(next)"
              >
                <svg lucideArrowRight aria-hidden="true"></svg
                >{{ t()('warehouseNext') }}
              </button>
            }
          </div>
        }
        @if (!choices().length) {
          <p>{{ t()('admissionEmpty') }}</p>
        }
      } @else {
        <erp-feedback
          [message]="
            t()(
              result.kind === 'denied' ? 'stockDenied' : 'warehouseReadFailed'
            )
          "
        />
        <button hlmBtn variant="outline" type="button" (click)="page.reload()">
          <svg lucideRefreshCw aria-hidden="true"></svg
          >{{ t()('partialRefresh') }}
        </button>
      }
    }
  `,
  styles: `
    select {
      display: block;
      max-inline-size: 100%;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
  `,
})
export class PartialWarehousePicker {
  readonly headers = input.required<Record<string, string>>();
  readonly label = input.required<string>();
  readonly excluded = input<string>();
  readonly disabled = input(false);
  readonly selected = output<Warehouse | null>();
  protected readonly t = inject(Preferences).t;
  protected readonly selection = signal('');
  protected readonly history = signal<(string | null)[]>([null]);
  protected readonly page = resource({
    params: () => ({ headers: this.headers(), after: this.history().at(-1) }),
    loader: ({ params, abortSignal }) => {
      const query = new URLSearchParams({ limit: '25' });
      if (params.after) query.set('after', params.after);
      return warehouseRequest(
        `${warehousesPath}?${query}`,
        params.headers,
        abortSignal,
        decodeWarehousePage,
      );
    },
  });
  protected readonly choices = computed(() => {
    const page = this.page.value();
    return page?.kind === 'ok'
      ? page.value.rows.filter(
          (row) => row.active && row.id !== this.excluded(),
        )
      : [];
  });

  protected choose(event: Event) {
    if (!(event.target instanceof HTMLSelectElement)) return;
    this.selection.set(event.target.value);
    this.selected.emit(
      this.choices().find(({ id }) => id === this.selection()) ?? null,
    );
  }

  protected move(next: string | null) {
    this.selection.set('');
    this.selected.emit(null);
    this.history.update((pages) =>
      next ? [...pages, next] : pages.slice(0, -1),
    );
  }
}
