import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { LucideCalculator, LucideSave, LucideSearch } from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  kgValue,
  measuredReadGrant,
  measuredReleaseGrant,
  plannedYield,
  setPlannedYield,
  measuredRevision,
  measuredSku,
  previewMeasuredRequirement,
  readMeasuredDefinition,
  type MaterialRole,
  type MeasuredDefinition,
  type MeasuredRead,
  type MeasuredRequirement,
} from './measured-definition-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { TableScroll } from './table-scroll';
import { MeasuredRelease } from './measured-release';
import { MeasuredRun } from './measured-run';
import { Feedback } from './ui';

const failures = {
  missing: 'measuredMissing',
  denied: 'measuredDenied',
  invalid: 'measuredInvalid',
  'no-yield': 'measuredNoYield',
  rejected: 'measuredRejected',
  unverified: 'measuredUnverified',
  unavailable: 'measuredUnavailable',
} as const satisfies Record<
  Exclude<MeasuredRead<unknown>['kind'], 'ok'>,
  Message
>;

const roles = {
  input: 'measuredInput',
  good_output: 'measuredGoodOutput',
  stockable_residue: 'measuredResidue',
} as const satisfies Record<MaterialRole, Message>;

@Component({
  selector: 'erp-measured-definition',
  imports: [
    Feedback,
    LucideCalculator,
    LucideSave,
    LucideSearch,
    MeasuredRelease,
    MeasuredRun,
    ReactiveFormsModule,
    TableScroll,
  ],
  template: `
    <section class="card" aria-labelledby="measured-title">
      <h2 id="measured-title">{{ t()('measured') }}</h2>
      <p>{{ t()('measuredIntro') }}</p>
      <form class="measured-form" [formGroup]="key" (ngSubmit)="read()">
        <div>
          <label for="measured-sku">{{ t()('measuredSku') }}</label>
          <input
            id="measured-sku"
            class="technical"
            formControlName="sku"
            maxlength="32"
            autocomplete="off"
            spellcheck="false"
          />
        </div>
        <div>
          <label for="measured-revision">{{ t()('measuredRevision') }}</label>
          <input
            id="measured-revision"
            class="technical"
            formControlName="revision"
            maxlength="32"
            autocomplete="off"
            spellcheck="false"
          />
        </div>
        <button type="submit" [disabled]="busy()">
          <svg lucideSearch aria-hidden="true"></svg>{{ t()('measuredRead') }}
        </button>
      </form>
      <erp-feedback
        [tone]="tone(definitionMessage())"
        [message]="text(definitionMessage())"
      />
      @if (releaseKey(); as key) {
        <erp-measured-release
          [sku]="key.sku"
          [revision]="key.revision"
          (released)="released($event)"
        />
      }
      @if (definition(); as found) {
        <erp-table-scroll labelledBy="measured-materials">
          <table class="workspace-table measured">
            <caption id="measured-materials">
              {{
                t()('measuredMaterials')
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col">{{ t()('measuredRole') }}</th>
                <th scope="col">{{ t()('measuredMaterial') }}</th>
                <th scope="col" class="number">
                  {{ t()('measuredIncrement') }}
                </th>
              </tr>
            </thead>
            <tbody>
              @for (pin of found.materials; track pin.sku) {
                <tr>
                  <td>{{ t()(roles[pin.role]) }}</td>
                  <th scope="row">
                    <span class="technical">{{ pin.sku }}</span>
                    ({{ pin.revision ?? t()('measuredUnversioned') }})
                  </th>
                  <td class="number">{{ pin.increment }} kg</td>
                </tr>
              }
            </tbody>
          </table>
        </erp-table-scroll>
        <form
          class="measured-form"
          (submit)="$event.preventDefault(); preview()"
        >
          <div>
            <label for="measured-target">{{ t()('measuredTarget') }}</label>
            <input
              id="measured-target"
              [formControl]="target"
              inputmode="decimal"
              autocomplete="off"
              maxlength="25"
            />
          </div>
          <button type="submit" [disabled]="busy()">
            <svg lucideCalculator aria-hidden="true"></svg
            >{{ t()('measuredPreview') }}
          </button>
        </form>
        <erp-feedback
          [tone]="tone(previewMessage())"
          [message]="text(previewMessage())"
        />
        @if (requirement(); as result) {
          <dl class="entity-details" aria-live="polite">
            <dt>{{ t()('measuredResult') }}</dt>
            <dd>
              <strong>{{ result.grossInput }} kg</strong>
              <span class="technical">{{ result.input.sku }}</span>
            </dd>
            <dt>{{ t()('measuredYield') }}</dt>
            <dd>{{ percent(result.plannedYield) }}</dd>
            <dd>
              {{
                t()(result.roundedUp ? 'measuredRoundedUp' : 'measuredExact')
              }}
            </dd>
          </dl>
        }
        @if (canSetYield()) {
          <form
            class="measured-form"
            (submit)="$event.preventDefault(); saveYield()"
          >
            <div>
              <label for="measured-yield">{{
                t()('measuredYieldLabel')
              }}</label>
              <input
                id="measured-yield"
                [formControl]="yieldInput"
                inputmode="decimal"
                autocomplete="off"
                maxlength="8"
                aria-describedby="measured-yield-permanent"
              />
            </div>
            <button type="submit" class="primary" [disabled]="busy()">
              <svg lucideSave aria-hidden="true"></svg
              >{{ t()('measuredYieldSet') }}
            </button>
            <p id="measured-yield-permanent">
              {{ t()('measuredYieldPermanent') }}
            </p>
          </form>
        }
        <erp-feedback
          [tone]="
            yieldMessage() === 'measuredYieldSaved'
              ? 'success'
              : tone(yieldMessage())
          "
          [message]="text(yieldMessage())"
        />
        <erp-measured-run [definition]="found" />
      }
    </section>
  `,
  styles: `
    .measured-form {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: var(--space-2) var(--space-3);
      margin-block: var(--space-2);
    }
    .measured-form > div {
      display: grid;
      gap: var(--space-1);
    }
    .measured {
      overflow-wrap: normal;
    }
    .measured :is(th, td) {
      white-space: nowrap;
    }
  `,
})
export class MeasuredDefinitionPanel {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly roles = roles;
  protected readonly key = new FormGroup({
    sku: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(measuredSku)],
    }),
    revision: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(measuredRevision)],
    }),
  });
  protected readonly target = new FormControl('', { nonNullable: true });
  protected readonly definition = signal<MeasuredDefinition | null>(null);
  protected readonly requirement = signal<MeasuredRequirement | null>(null);
  protected readonly definitionMessage = signal<Message | null>(null);
  protected readonly previewMessage = signal<Message | null>(null);
  protected readonly yieldMessage = signal<Message | null>(null);
  protected readonly yieldInput = new FormControl('', { nonNullable: true });
  protected readonly busy = computed(
    () =>
      this.definitionMessage() === 'measuredLoading' ||
      this.previewMessage() === 'measuredPreviewLoading' ||
      this.yieldMessage() === 'measuredYieldSaving',
  );
  private readonly readKey = signal<{ sku: string; revision: string } | null>(
    null,
  );
  // Release is offered only for a key the owner reported as absent.
  protected readonly releaseKey = computed(() =>
    this.definitionMessage() === 'measuredMissing' &&
    (this.api.grant()?.permissions.includes(measuredReleaseGrant) ?? false)
      ? this.readKey()
      : null,
  );
  // Offered only after the owner reported no yield, for exactly one input.
  protected readonly canSetYield = computed(
    () =>
      this.previewMessage() === 'measuredNoYield' &&
      (this.definition()?.materials.filter((pin) => pin.role === 'input')
        .length ?? 0) === 1 &&
      (this.api.grant()?.permissions.includes(measuredReleaseGrant) ?? false),
  );
  private lifetime = new AbortController();

  constructor() {
    effect(() => {
      this.api.scopedContext();
      untracked(() => this.reset());
    });
    // A changed key or target needs a new owner read.
    this.key.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.definition.set(null);
      this.requirement.set(null);
      this.previewMessage.set(null);
      this.yieldMessage.set(null);
      this.readKey.set(null);
      if (this.definitionMessage() !== 'measuredLoading')
        this.definitionMessage.set(null);
    });
    this.target.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.requirement.set(null));
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected tone(message: Message | null) {
    return message &&
      message !== 'measuredLoading' &&
      message !== 'measuredPreviewLoading'
      ? ('error' as const)
      : ('neutral' as const);
  }

  // Display only; the owner's decimal stays the calculation basis.
  protected percent(value: string) {
    return new Intl.NumberFormat(this.preferences.locale(), {
      style: 'percent',
      maximumFractionDigits: 4,
    }).format(Number(value));
  }

  protected text(message: Message | null) {
    return message ? this.t()(message) : '';
  }

  protected async read() {
    if (this.busy() || !this.allowed()) return;
    const { sku, revision } = this.key.getRawValue();
    if (this.key.invalid) {
      this.definitionMessage.set('measuredInvalid');
      return;
    }
    const signal = this.lifetime.signal;
    this.readKey.set({ sku, revision });
    this.definitionMessage.set('measuredLoading');
    const result = await readMeasuredDefinition(
      sku,
      revision,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    if (result.kind === 'ok') {
      this.definitionMessage.set(null);
      this.definition.set(result.value);
    } else {
      this.definition.set(null);
      this.definitionMessage.set(failures[result.kind]);
    }
  }

  protected released(definition: MeasuredDefinition) {
    this.definitionMessage.set(null);
    this.definition.set(definition);
  }

  protected async preview() {
    const definition = this.definition();
    if (this.busy() || !definition || !this.allowed()) return;
    const target = this.target.value.trim();
    if (!kgValue.test(target) || /^0(\.0*)?$/.test(target)) {
      this.previewMessage.set('measuredTargetInvalid');
      return;
    }
    const signal = this.lifetime.signal;
    this.yieldMessage.set(null);
    this.previewMessage.set('measuredPreviewLoading');
    const result = await previewMeasuredRequirement(
      definition,
      target,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    if (result.kind === 'ok') {
      this.previewMessage.set(null);
      this.requirement.set(result.value);
    } else {
      this.requirement.set(null);
      this.previewMessage.set(failures[result.kind]);
    }
  }

  protected async saveYield() {
    const definition = this.definition();
    if (this.busy() || !definition || !this.canSetYield()) return;
    const value = this.yieldInput.value.trim();
    if (!plannedYield.test(value)) {
      this.yieldMessage.set('measuredYieldInvalid');
      return;
    }
    const signal = this.lifetime.signal;
    this.yieldMessage.set('measuredYieldSaving');
    const result = await setPlannedYield(
      definition,
      value,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    if (result.kind === 'ok') {
      // The preview reads the owner's stored yield; nothing is assumed here.
      this.previewMessage.set(null);
      this.yieldInput.reset();
      this.yieldMessage.set('measuredYieldSaved');
      return;
    }
    this.yieldMessage.set(
      result.kind === 'conflict'
        ? 'measuredYieldConflict'
        : result.kind === 'rejected'
          ? 'measuredYieldRejected'
          : result.kind === 'denied'
            ? 'measuredYieldDenied'
            : failures[result.kind],
    );
  }

  private allowed() {
    return this.api.grant()?.permissions.includes(measuredReadGrant) ?? false;
  }

  private reset() {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    this.definition.set(null);
    this.requirement.set(null);
    this.definitionMessage.set(null);
    this.previewMessage.set(null);
    this.yieldMessage.set(null);
  }
}
