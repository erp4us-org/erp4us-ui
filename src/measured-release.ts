import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
} from '@angular/forms';
import { LucidePlus, LucideStamp, LucideTrash2 } from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  measuredRevision,
  measuredSku,
  releaseMeasuredDefinition,
  type MeasuredDefinition,
  type ReleaseWrite,
} from './measured-definition-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback } from './ui';

const failures = {
  conflict: 'measuredReleaseConflict',
  rejected: 'measuredReleaseRejected',
  denied: 'measuredReleaseDenied',
  unverified: 'measuredUnverified',
  unknown: 'measuredReleaseUnknown',
} as const satisfies Record<Exclude<ReleaseWrite['kind'], 'ok'>, Message>;

const inputLine = () =>
  new FormGroup({
    sku: new FormControl('', { nonNullable: true }),
    revision: new FormControl('', { nonNullable: true }),
  });

// Releases an immutable measured definition for a key the owner reported as
// absent. Every material is named explicitly by the operator.
@Component({
  selector: 'erp-measured-release',
  imports: [
    Feedback,
    LucidePlus,
    LucideStamp,
    LucideTrash2,
    ReactiveFormsModule,
  ],
  template: `
    <form
      class="release"
      aria-labelledby="measured-release-title"
      (submit)="$event.preventDefault(); release()"
    >
      <h3 id="measured-release-title">
        {{ t()('measuredRelease') }}:
        <span class="technical">{{ sku() }}</span> ({{ revision() }})
      </h3>
      <p id="measured-release-intro">{{ t()('measuredReleaseIntro') }}</p>
      <fieldset>
        <legend>{{ t()('measuredReleaseInputs') }}</legend>
        @for (line of inputs.controls; track line; let i = $index) {
          <div class="line" [formGroup]="line">
            <label>
              {{ t()('measuredReleaseInputSku') }} {{ i + 1 }}
              <input
                class="technical"
                formControlName="sku"
                maxlength="32"
                autocomplete="off"
                spellcheck="false"
              />
            </label>
            <label>
              {{ t()('measuredReleaseInputRevision') }} {{ i + 1 }}
              <input
                class="technical"
                formControlName="revision"
                maxlength="32"
                autocomplete="off"
                spellcheck="false"
              />
            </label>
            @if (inputs.length > 1) {
              <button type="button" [disabled]="busy()" (click)="remove(i)">
                <svg lucideTrash2 aria-hidden="true"></svg
                >{{ t()('measuredReleaseRemoveInput') }} {{ i + 1 }}
              </button>
            }
          </div>
        }
        @if (inputs.length < 16) {
          <button type="button" [disabled]="busy()" (click)="add()">
            <svg lucidePlus aria-hidden="true"></svg
            >{{ t()('measuredReleaseAddInput') }}
          </button>
        }
      </fieldset>
      <label for="measured-release-residues">{{
        t()('measuredReleaseResidues')
      }}</label>
      <input
        id="measured-release-residues"
        class="technical"
        [formControl]="residues"
        maxlength="300"
        autocomplete="off"
        spellcheck="false"
      />
      <button
        type="submit"
        class="primary"
        aria-describedby="measured-release-intro"
        [disabled]="busy()"
      >
        <svg lucideStamp aria-hidden="true"></svg
        >{{ t()('measuredReleaseSubmit') }}
      </button>
      <erp-feedback
        [tone]="message() === 'measuredReleasing' ? 'neutral' : 'error'"
        [message]="message() ? t()(message()!) : ''"
      />
    </form>
  `,
  styles: `
    .release {
      display: grid;
      gap: var(--space-2);
      justify-items: start;
      margin-block-start: var(--space-3);
    }
    fieldset {
      display: grid;
      gap: var(--space-2);
      justify-items: start;
      border: 1px solid var(--edge);
      border-radius: var(--radius-sm);
      padding: var(--space-2) var(--space-3);
    }
    .line {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: var(--space-2);
    }
    .line label {
      display: grid;
      gap: var(--space-1);
    }
  `,
})
export class MeasuredRelease {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  readonly sku = input.required<string>();
  readonly revision = input.required<string>();
  readonly released = output<MeasuredDefinition>();
  protected readonly inputs = new FormArray([inputLine()]);
  protected readonly residues = new FormControl('', { nonNullable: true });
  protected readonly message = signal<Message | null>(null);
  protected readonly busy = computed(
    () => this.message() === 'measuredReleasing',
  );
  private lifetime = new AbortController();

  constructor() {
    effect(() => {
      this.sku();
      this.revision();
      this.api.scopedContext();
      untracked(() => {
        this.lifetime.abort();
        this.lifetime = new AbortController();
        this.message.set(null);
      });
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected add() {
    if (this.inputs.length < 16) this.inputs.push(inputLine());
  }

  protected remove(index: number) {
    if (this.inputs.length > 1) this.inputs.removeAt(index);
  }

  protected async release() {
    if (this.busy()) return;
    const sku = this.sku();
    const inputs = this.inputs.getRawValue().map((line) => ({
      sku: line.sku.trim(),
      revision: line.revision.trim() || null,
    }));
    const residues = this.residues.value
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    const all = [sku, ...inputs.map((line) => line.sku), ...residues];
    if (
      !inputs.every(
        (line) =>
          measuredSku.test(line.sku) &&
          (line.revision === null || measuredRevision.test(line.revision)),
      ) ||
      !residues.every((residue) => measuredSku.test(residue)) ||
      residues.length > 8 ||
      // One occurrence per SKU across all roles.
      new Set(all).size !== all.length
    ) {
      this.message.set('measuredReleaseInvalid');
      return;
    }
    const signal = this.lifetime.signal;
    this.message.set('measuredReleasing');
    const result = await releaseMeasuredDefinition(
      sku,
      this.revision(),
      inputs,
      residues,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    if (result.kind === 'ok') {
      this.message.set(null);
      this.released.emit(result.value);
    } else this.message.set(failures[result.kind]);
  }
}
