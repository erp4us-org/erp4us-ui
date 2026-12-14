import {
  Component,
  ElementRef,
  inject,
  input,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { LucideCheck, LucideX } from '@lucide/angular';
import { decodeTerms, type KanbanPoint, type KanbanSetup } from './kanban-api';
import {
  WarehouseBinPicker,
  type WarehouseBinChoice,
} from './warehouse-bin-picker';
import { Preferences } from './preferences';
import { Feedback } from './ui';

export interface PointReview {
  body: KanbanSetup;
  sourceLabel: string;
  destinationLabel: string;
}

@Component({
  selector: 'erp-kanban-point-editor',
  imports: [
    Feedback,
    WarehouseBinPicker,
    LucideCheck,
    LucideX,
    ReactiveFormsModule,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="review()">
      <h2>{{ t()(point() ? 'kanbanEdit' : 'kanbanNew') }}</h2>
      @if (point()) {
        <p>{{ t()('kanbanPointChange') }}</p>
        <label class="active-choice"
          ><input type="checkbox" formControlName="active" />
          {{ t()('kanbanPointActive') }}</label
        >
      }
      <fieldset [disabled]="!form.controls.active.value">
        <legend>{{ t()('kanbanPoint') }}</legend>
        <div class="filter-bar">
          <label
            >{{ t()('warehouseSku')
            }}<input formControlName="sku" maxlength="32" required
          /></label>
          <label
            >{{ t()('stockRevision')
            }}<input formControlName="revision" maxlength="32" required
          /></label>
          <label
            >{{ t()('kanbanContainer')
            }}<input
              formControlName="quantity"
              inputmode="numeric"
              maxlength="7"
              required
          /></label>
        </div>
        <div class="bins">
          <div>
            @if (initialSource(); as bin) {
              <p>{{ t()('kanbanCurrentBin') }}: {{ bin.label }}</p>
            }
            <erp-warehouse-bin-picker
              [headers]="headers()"
              warehouseLabel="kanbanSourceWarehouse"
              binLabel="kanbanSource"
              [disabled]="!form.controls.active.value"
              (selected)="source.set($event)"
            />
          </div>
          <div>
            @if (initialDestination(); as bin) {
              <p>{{ t()('kanbanCurrentBin') }}: {{ bin.label }}</p>
            }
            <erp-warehouse-bin-picker
              [headers]="headers()"
              warehouseLabel="kanbanDestinationWarehouse"
              binLabel="kanbanDestination"
              [disabled]="!form.controls.active.value"
              (selected)="destination.set($event)"
            />
          </div>
        </div>
      </fieldset>
      <div class="actions">
        <button type="submit" #reviewTrigger>
          <svg lucideCheck aria-hidden="true"></svg
          >{{ t()('kanbanReviewPoint') }}
        </button>
        @if (point()) {
          <button type="button" class="secondary" (click)="dismissed.emit()">
            <svg lucideX aria-hidden="true"></svg>{{ t()('cancel') }}
          </button>
        }
      </div>
      @if (invalid()) {
        <erp-feedback [message]="t()('warehouseInvalid')" />
      }
    </form>
  `,
  styles: `
    form,
    .bins {
      display: grid;
      gap: var(--section-gap);
    }
    fieldset {
      min-inline-size: 0;
    }
    .bins {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
    }
    .active-choice {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-block-size: var(--control);
    }
    .active-choice input {
      inline-size: 1.15rem;
      block-size: 1.15rem;
      min-block-size: 0;
      margin: 0;
      accent-color: var(--accent);
    }
  `,
})
export class KanbanPointEditor implements OnInit {
  readonly headers = input.required<Record<string, string>>();
  readonly point = input<KanbanPoint>();
  readonly initialSource = input<WarehouseBinChoice>();
  readonly initialDestination = input<WarehouseBinChoice>();
  readonly reviewed = output<PointReview>();
  readonly dismissed = output<void>();
  private readonly reviewTrigger =
    viewChild.required<ElementRef<HTMLButtonElement>>('reviewTrigger');
  protected readonly t = inject(Preferences).t;
  protected readonly source = signal<WarehouseBinChoice | null>(null);
  protected readonly destination = signal<WarehouseBinChoice | null>(null);
  protected readonly invalid = signal(false);
  protected readonly form = new FormGroup({
    sku: new FormControl('', { nonNullable: true }),
    revision: new FormControl('', { nonNullable: true }),
    quantity: new FormControl('', { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true }),
  });

  ngOnInit() {
    const point = this.point();
    if (!point) return;
    this.source.set(this.initialSource() ?? null);
    this.destination.set(this.initialDestination() ?? null);
    const { sku, revision, container_quantity } = point.terms;
    this.form.setValue({
      sku,
      revision,
      quantity: container_quantity,
      active: point.active,
    });
  }

  protected review() {
    const point = this.point();
    const { sku, revision, quantity, active } = this.form.getRawValue();
    const source = active ? this.source() : this.initialSource();
    const destination = active ? this.destination() : this.initialDestination();
    const terms =
      !active && point
        ? point.terms
        : decodeTerms({
            source: source?.bin,
            destination: destination?.bin,
            sku: sku.trim(),
            revision: revision.trim(),
            unit: 'EA',
            container_quantity: quantity.trim(),
          });
    this.invalid.set(!terms || !source || !destination);
    if (terms && source && destination) {
      this.reviewed.emit({
        body: { expected_revision: point?.revision ?? 0, active, terms },
        sourceLabel: source.label,
        destinationLabel: destination.label,
      });
    }
  }

  focusReview() {
    this.reviewTrigger().nativeElement.focus();
  }
}
