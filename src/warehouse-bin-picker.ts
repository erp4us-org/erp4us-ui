import {
  Component,
  computed,
  inject,
  input,
  output,
  resource,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import type { Message } from './messages';
import { PartialWarehousePicker } from './partial-warehouse-picker';
import { Preferences } from './preferences';
import { Feedback } from './ui';
import { readWarehouseLayout, type Warehouse } from './warehouse-api';

export interface WarehouseBinChoice {
  bin: { warehouse_id: string; location_id: string };
  label: string;
}

@Component({
  selector: 'erp-warehouse-bin-picker',
  imports: [Feedback, PartialWarehousePicker, ReactiveFormsModule],
  template: `
    <erp-partial-warehouse-picker
      [headers]="headers()"
      [label]="t()(warehouseLabel())"
      [disabled]="disabled()"
      (selected)="chooseWarehouse($event)"
    />
    @if (layout.isLoading()) {
      <erp-feedback [message]="t()('stockLoading')" />
    } @else if (layout.value(); as result) {
      @if (
        result.kind === 'ok' && result.value.warehouse.active && bins().length
      ) {
        <label>
          {{ t()(binLabel()) }}
          <select
            [value]="selection.value"
            [disabled]="disabled()"
            (change)="chooseBin($event)"
          >
            <option value="">{{ t()('locatedChooseBin') }}</option>
            @for (bin of bins(); track bin.id) {
              <option [value]="bin.id">{{ bin.name }} · {{ bin.code }}</option>
            }
          </select>
        </label>
      } @else {
        <erp-feedback
          [message]="
            t()(result.kind === 'ok' ? 'locatedNoBins' : notices[result.kind])
          "
        />
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-2);
      min-inline-size: 0;
    }
    select {
      display: block;
      max-inline-size: 100%;
    }
  `,
})
export class WarehouseBinPicker {
  readonly headers = input.required<Record<string, string>>();
  readonly warehouseLabel = input.required<Message>();
  readonly binLabel = input.required<Message>();
  readonly disabled = input(false);
  readonly selected = output<WarehouseBinChoice | null>();
  protected readonly t = inject(Preferences).t;
  protected readonly notices = {
    denied: 'stockDenied',
    missing: 'warehouseReadFailed',
    unavailable: 'stockOwnerUnavailable',
    invalid: 'warehouseInvalid',
    failed: 'warehouseReadFailed',
    stale: 'warehouseStale',
    conflict: 'warehouseStale',
  } as const;
  protected readonly selection = new FormControl('', { nonNullable: true });
  private readonly warehouse = signal<Warehouse | null>(null);
  protected readonly layout = resource({
    params: () => {
      const warehouse = this.warehouse();
      return warehouse
        ? { id: warehouse.id, headers: this.headers() }
        : undefined;
    },
    loader: ({ params, abortSignal }) =>
      readWarehouseLayout(params.id, params.headers, abortSignal),
  });
  protected readonly bins = computed(() => {
    const result = this.layout.value();
    return result?.kind === 'ok'
      ? result.value.locations.filter((row) => row.active)
      : [];
  });

  protected chooseWarehouse(warehouse: Warehouse | null) {
    this.selection.reset();
    this.warehouse.set(warehouse);
    this.selected.emit(null);
  }

  protected chooseBin(event: Event) {
    if (this.disabled() || !(event.target instanceof HTMLSelectElement)) return;
    this.selection.setValue(event.target.value);
    const result = this.layout.value();
    const location = this.bins().find(({ id }) => id === this.selection.value);
    if (result?.kind !== 'ok' || !result.value.warehouse.active || !location) {
      this.selected.emit(null);
      return;
    }
    const warehouse = result.value.warehouse;
    this.selected.emit({
      bin: { warehouse_id: warehouse.id, location_id: location.id },
      label: `${warehouse.name} · ${warehouse.code} / ${location.name} · ${location.code}`,
    });
  }
}
