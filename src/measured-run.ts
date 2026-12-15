import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormRecord, ReactiveFormsModule } from '@angular/forms';
import { LucidePlus, LucideSave, LucideSearch } from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  kgText,
  kgUnits,
  measuredCompleteGrant,
  readMeasuredCompletion,
  recordMeasuredCompletion,
  type MaterialRole,
  type MeasuredCompletion,
  type MeasuredDefinition,
} from './measured-definition-api';
import type { Message } from './messages';
import { MeasuredPostingPanel } from './measured-posting';
import { PartialWarehousePicker } from './partial-warehouse-picker';
import { Preferences } from './preferences';
import { TableScroll } from './table-scroll';
import { Feedback } from './ui';
import type { Warehouse } from './warehouse-api';

const roles = {
  input: 'measuredInput',
  good_output: 'measuredGoodOutput',
  stockable_residue: 'measuredResidue',
} as const satisfies Record<MaterialRole, Message>;

const writeMessages = {
  conflict: 'measuredRunConflict',
  rejected: 'measuredRunRejected',
  missing: 'measuredRunMissing',
  denied: 'measuredRunDenied',
  unverified: 'measuredUnverified',
  unknown: 'measuredRunUnknown',
} as const;

const readMessages = {
  missing: 'measuredMissing',
  denied: 'measuredDenied',
  invalid: 'measuredRunIdInvalid',
  'no-yield': 'measuredUnavailable',
  rejected: 'measuredUnavailable',
  unverified: 'measuredUnverified',
  unavailable: 'measuredUnavailable',
} as const;

@Component({
  selector: 'erp-measured-run',
  imports: [
    Feedback,
    LucidePlus,
    LucideSave,
    LucideSearch,
    MeasuredPostingPanel,
    PartialWarehousePicker,
    ReactiveFormsModule,
    TableScroll,
  ],
  template: `
    @if (canRecord() && !recorded()) {
      <form
        class="measured-run"
        aria-labelledby="measured-run-title"
        (submit)="$event.preventDefault(); record()"
      >
        <h3 id="measured-run-title">{{ t()('measuredRun') }}</h3>
        <p>{{ t()('measuredRunIntro') }}</p>
        <erp-partial-warehouse-picker
          [headers]="headers()"
          [label]="t()('measuredRunWarehouse')"
          [disabled]="busy()"
          (selected)="warehouse.set($event)"
        />
        @for (pin of definition().materials; track pin.sku) {
          <div class="field">
            <label [for]="'measured-run-' + pin.sku">
              {{ t()(roles[pin.role]) }} ·
              <span class="technical">{{ pin.sku }}</span>
              · {{ t()('measuredRunQuantity') }}
            </label>
            <input
              [id]="'measured-run-' + pin.sku"
              [formControl]="control(pin.sku)"
              inputmode="decimal"
              autocomplete="off"
              maxlength="25"
              [attr.aria-describedby]="'measured-run-hint-' + pin.sku"
            />
            <small [id]="'measured-run-hint-' + pin.sku">
              {{ t()('measuredIncrement') }}: {{ pin.increment }} kg
              @if (offIncrement().includes(pin.sku)) {
                · <strong>{{ t()('measuredRunIncrement') }}</strong>
              }
            </small>
          </div>
        }
        <p>
          {{ t()('measuredRunVariance') }}:
          <strong>{{ variance() ?? '—' }}</strong>
          @if (variance() !== null) {
            kg
          }
          <small>({{ t()('measuredRunVarianceHint') }})</small>
        </p>
        <p id="measured-run-permanent">{{ t()('measuredRunPermanent') }}</p>
        <button
          type="submit"
          class="primary"
          aria-describedby="measured-run-permanent"
          [disabled]="busy()"
        >
          <svg lucideSave aria-hidden="true"></svg
          >{{ t()('measuredRunRecord') }}
        </button>
        <erp-feedback
          [tone]="message() === 'measuredRunRecording' ? 'neutral' : 'error'"
          [message]="message() ? t()(message()!) : ''"
        />
      </form>
    }
    @if (recorded(); as run) {
      <p role="status">
        {{ t()('measuredRunRecorded') }}
        <span class="technical">{{ run.runId }}</span>
      </p>
      <button type="button" (click)="restart()">
        <svg lucidePlus aria-hidden="true"></svg>{{ t()('measuredRunNew') }}
      </button>
    }
    <form class="measured-read" (submit)="$event.preventDefault(); read()">
      <div class="field">
        <label for="measured-run-id">{{ t()('measuredRunReadId') }}</label>
        <input
          id="measured-run-id"
          class="technical"
          [formControl]="runId"
          maxlength="36"
          autocomplete="off"
          spellcheck="false"
        />
      </div>
      <button type="submit" [disabled]="busy()">
        <svg lucideSearch aria-hidden="true"></svg>{{ t()('measuredRunRead') }}
      </button>
    </form>
    <erp-feedback
      tone="error"
      [message]="readMessage() ? t()(readMessage()!) : ''"
    />
    @if (shown(); as run) {
      <erp-table-scroll labelledBy="measured-run-materials">
        <table class="workspace-table measured-actuals">
          <caption id="measured-run-materials">
            {{
              t()('measuredRunMaterials')
            }}
            ·
            <span class="technical">{{ run.definitionSku }}</span>
            ({{
              run.definitionRevision
            }})
          </caption>
          <thead>
            <tr>
              <th scope="col">{{ t()('measuredRole') }}</th>
              <th scope="col">{{ t()('measuredMaterial') }}</th>
              <th scope="col" class="number">
                {{ t()('measuredRunQuantity') }}
              </th>
            </tr>
          </thead>
          <tbody>
            @for (actual of run.materials; track actual.pin.sku) {
              <tr>
                <td>{{ t()(roles[actual.pin.role]) }}</td>
                <th scope="row" class="technical">{{ actual.pin.sku }}</th>
                <td class="number">{{ actual.quantity }}</td>
              </tr>
            }
            <tr>
              <td colspan="2">{{ t()('measuredRunVariance') }}</td>
              <td class="number">{{ run.variance }}</td>
            </tr>
          </tbody>
        </table>
      </erp-table-scroll>
      <erp-measured-posting [completion]="run" />
    }
  `,
  styles: `
    .measured-run,
    .measured-read {
      display: grid;
      gap: var(--space-2);
      justify-items: start;
      margin-block: var(--space-3);
    }
    .field {
      display: grid;
      gap: var(--space-1);
    }
    .field small {
      color: var(--muted);
    }
    .measured-actuals {
      overflow-wrap: normal;
    }
    .measured-actuals :is(th, td) {
      white-space: nowrap;
    }
  `,
})
export class MeasuredRun {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly roles = roles;
  readonly definition = input.required<MeasuredDefinition>();
  protected readonly headers = computed(() => {
    this.api.scopedContext();
    return this.api.requestHeaders();
  });
  protected readonly canRecord = computed(
    () =>
      this.api.grant()?.permissions.includes(measuredCompleteGrant) ?? false,
  );
  protected readonly form = new FormRecord<FormControl<string>>({});
  private readonly values = signal<Record<string, string>>({});
  protected readonly warehouse = signal<Warehouse | null>(null);
  protected readonly message = signal<Message | null>(null);
  protected readonly readMessage = signal<Message | null>(null);
  protected readonly recorded = signal<MeasuredCompletion | null>(null);
  protected readonly fetched = signal<MeasuredCompletion | null>(null);
  protected readonly shown = computed(() => this.fetched() ?? this.recorded());
  protected readonly runId = new FormControl('', { nonNullable: true });
  protected readonly busy = computed(
    () => this.message() === 'measuredRunRecording',
  );
  /** Materials whose entry is not a multiple of the frozen increment. */
  protected readonly offIncrement = computed(() => {
    const values = this.values();
    return this.definition().materials.flatMap((pin) => {
      const value = kgUnits(values[pin.sku]?.trim() ?? '');
      const step = kgUnits(pin.increment);
      return value !== null && value > 0n && step && value % step !== 0n
        ? [pin.sku]
        : [];
    });
  });
  /** Total input minus good output and residues, or null while incomplete. */
  protected readonly variance = computed(() => {
    const values = this.values();
    let total = 0n;
    for (const pin of this.definition().materials) {
      const value = kgUnits(values[pin.sku]?.trim() ?? '');
      if (value === null || value <= 0n) return null;
      total += pin.role === 'input' ? value : -value;
    }
    return total >= 0n ? kgText(total) : null;
  });
  private command: { identity: string; id: string } | null = null;
  private lifetime = new AbortController();

  constructor() {
    effect(() => {
      const definition = this.definition();
      this.api.scopedContext();
      untracked(() => {
        this.lifetime.abort();
        this.lifetime = new AbortController();
        for (const name of Object.keys(this.form.controls))
          this.form.removeControl(name, { emitEvent: false });
        for (const pin of definition.materials)
          this.form.addControl(
            pin.sku,
            new FormControl('', { nonNullable: true }),
            { emitEvent: false },
          );
        this.values.set({});
        this.restart();
      });
    });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.values.set(this.form.getRawValue());
      if (this.message() !== 'measuredRunRecording') this.message.set(null);
    });
    this.runId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.readMessage.set(null));
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected control(sku: string) {
    return (
      this.form.controls[sku] ?? new FormControl('', { nonNullable: true })
    );
  }

  protected restart() {
    this.command = null;
    this.recorded.set(null);
    this.fetched.set(null);
    this.message.set(null);
    this.readMessage.set(null);
    this.form.reset({}, { emitEvent: false });
    this.values.set({});
  }

  protected async record() {
    const definition = this.definition();
    const scope = this.api.grant();
    if (this.busy() || !this.canRecord() || !scope) return;
    const warehouse = this.warehouse();
    if (!warehouse) {
      this.message.set('measuredRunNoWarehouse');
      return;
    }
    const values = this.form.getRawValue();
    const quantities = new Map<string, string>();
    for (const pin of definition.materials) {
      const units = kgUnits(values[pin.sku]?.trim() ?? '');
      if (units === null || units <= 0n) {
        this.message.set('measuredRunMissingValue');
        return;
      }
      // The canonical text is what the owner compares on replay.
      quantities.set(pin.sku, kgText(units));
    }
    if (this.offIncrement().length) {
      this.message.set('measuredRunRejected');
      return;
    }
    const variance = this.variance();
    if (variance === null) {
      this.message.set('measuredRunNegative');
      return;
    }
    const actuals = { warehouseId: warehouse.id, quantities, variance };
    const identity = JSON.stringify([
      definition.sku,
      definition.revision,
      warehouse.id,
      [...quantities],
    ]);
    // An unknown outcome is retried with the same run ID.
    if (this.command?.identity !== identity)
      this.command = { identity, id: crypto.randomUUID() };
    const runId = this.command.id;
    const signal = this.lifetime.signal;
    this.message.set('measuredRunRecording');
    const result = await recordMeasuredCompletion(
      runId,
      definition,
      actuals,
      scope,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    if (result.kind === 'ok') {
      this.message.set(null);
      this.fetched.set(null);
      this.recorded.set(result.value);
      this.runId.setValue(runId, { emitEvent: false });
      return;
    }
    this.message.set(writeMessages[result.kind]);
    if (result.kind === 'unknown')
      this.runId.setValue(runId, { emitEvent: false });
  }

  protected async read() {
    const scope = this.api.grant();
    if (this.busy() || !scope) return;
    const signal = this.lifetime.signal;
    this.readMessage.set(null);
    const result = await readMeasuredCompletion(
      this.runId.value.trim(),
      scope,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    if (result.kind === 'ok') this.fetched.set(result.value);
    else {
      this.fetched.set(null);
      this.readMessage.set(readMessages[result.kind]);
    }
  }
}
