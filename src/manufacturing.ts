import { ActionIcon } from './action-icon';
import { RecordList, RecordCell } from './record-list';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { ArticleApi } from './article-api';
import {
  decodeMaterialPlan,
  decodePlanningProducts,
  fetchBomEvidence,
  validOutputPieces,
  type MaterialPlan,
  type PlanningProduct,
} from './bom-revision-api';
import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';
import { MeasuredDefinitionPanel } from './measured-definition';
import { measuredReadGrant } from './measured-definition-api';
import { Preferences } from './preferences';
import { Feedback, PageHeading, Section } from './ui';
import { Values } from './values';

@Component({
  imports: [
    ActionIcon,
    RecordList,
    RecordCell,
    ReactiveFormsModule,
    HlmButtonImports,
    HlmCard,
    HlmInputImports,
    HlmLabelImports,
    HlmNativeSelectImports,
    Section,
    NgTemplateOutlet,
    RouterLink,
    Feedback,
    MeasuredDefinitionPanel,
    PageHeading,
  ],
  host: { class: 'block min-w-0 @container' },
  template: `
    <erp-page-heading
      [title]="t()('materialNeeds')"
      [description]="t()('manufacturingIntro')"
    />
    @if (!api.canPlan()) {
      <p>{{ t()('noPlanningGrant') }}</p>
      <a routerLink="/local-access">{{ t()('access') }}</a>
    } @else {
      @if (products().length) {
        <form
          hlmCard
          size="sm"
          class="grid min-w-0 grid-cols-1 items-end gap-3 px-3 @2xl:grid-cols-[minmax(0,1fr)_7rem_auto]"
          [formGroup]="form"
          (ngSubmit)="calculate()"
        >
          <div class="grid min-w-0 gap-2 @container">
            <div class="flex flex-wrap items-baseline justify-between gap-x-2">
              <label hlmLabel for="planning-product">{{
                t()('planningProduct')
              }}</label>
              <!-- Native selects can clip the revision after a long name. -->
              <span
                class="muted text-sm [overflow-wrap:anywhere] @2xl:hidden"
                aria-hidden="true"
                >{{ form.controls.product.value }}</span
              >
            </div>
            <hlm-native-select
              selectId="planning-product"
              class="w-full min-w-0"
              selectClass="truncate"
              [attr.title]="form.controls.product.value"
              formControlName="product"
            >
              @for (item of products(); track item.sku + '/' + item.revision) {
                <option
                  hlmNativeSelectOption
                  [value]="item.sku + '/' + item.revision"
                >
                  {{ item.sku }} · {{ item.name }} ({{ item.revision }})
                </option>
              }
            </hlm-native-select>
          </div>
          <div class="grid min-w-0 gap-2">
            <label hlmLabel for="planning-pieces">{{
              t()('planningPieces')
            }}</label>
            <input
              hlmInput
              id="planning-pieces"
              inputmode="numeric"
              autocomplete="off"
              formControlName="pieces"
              [attr.aria-invalid]="message() === 'planningInvalid' || null"
              [attr.aria-describedby]="
                message() === 'planningInvalid' ? 'planning-feedback' : null
              "
              required
            />
          </div>
          <button hlmBtn type="submit" [disabled]="pending()">
            <erp-action-icon action="calculate" />
            {{ t()('calculatePlan') }}
          </button>
        </form>
      }
      <erp-feedback
        id="planning-feedback"
        [message]="feedback()"
        [tone]="message() === 'planningInvalid' ? 'error' : 'neutral'"
      />
      @if (
        (!products().length && message() !== 'busy') ||
        message() === 'planningMissing'
      ) {
        <button hlmBtn type="button" variant="outline" (click)="reload()">
          <erp-action-icon action="retry" />
          {{ t()('planningReload') }}
        </button>
      }
      <span class="sr-only" role="status">{{
        result() ? t()('planCalculated') : ''
      }}</span>
      @if (result(); as plan) {
        <div
          class="mt-(--section-gap) grid min-w-0 grid-cols-1 items-start gap-(--section-gap) @5xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
        >
          <erp-section
            class="min-w-0 [overflow-wrap:anywhere]"
            [title]="
              t()('structure') +
              ': ' +
              plan.sku +
              ' · ' +
              plan.revision +
              ' × ' +
              format().decimal(plan.pieces)
            "
          >
            <ng-template #tree let-nodes>
              <ul class="m-0 list-none p-0 text-sm">
                @for (node of nodes; track $index) {
                  <li>
                    @if (node.children.length) {
                      <details open>
                        <summary
                          class="min-h-(--control) cursor-pointer rounded-sm py-1.5 font-medium focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {{ format().decimal(node.pieces) }} × {{ node.sku }} ·
                          {{ node.name }} ({{ node.revision }})
                        </summary>
                        <div class="ms-1 border-s ps-2">
                          <ng-container
                            *ngTemplateOutlet="
                              tree;
                              context: { $implicit: node.children }
                            "
                          />
                        </div>
                      </details>
                    } @else {
                      <div class="py-1.5">
                        {{ format().decimal(node.pieces) }} × {{ node.sku }} ·
                        {{ node.name }}
                      </div>
                    }
                  </li>
                }
              </ul>
            </ng-template>
            <ng-container
              *ngTemplateOutlet="tree; context: { $implicit: plan.tree }"
            />
          </erp-section>
          <erp-section class="min-w-0" [title]="t()('grossMaterials')">
            <erp-record-list
              key="sku"
              [caption]="t()('grossMaterials')"
              [hideCaption]="true"
              [rows]="plan.materials"
            >
              <ng-template
                [erpCellOf]="plan.materials"
                [sortValue]="(material) => material.sku"
                erpCell="sku"
                [label]="t()('sku')"
                let-material
              >
                {{ material.sku }}
              </ng-template>
              <ng-template
                [erpCellOf]="plan.materials"
                [sortValue]="(material) => material.name"
                erpCell="name"
                [label]="t()('name')"
                let-material
              >
                {{ material.name }}
              </ng-template>
              <ng-template
                [erpCellOf]="plan.materials"
                [sortValue]="(material) => material.pieces"
                erpCell="planningPieces"
                [label]="t()('planningPieces')"
                let-material
                numeric
              >
                {{ format().quantity(material.pieces, material.unit) }}
              </ng-template>
            </erp-record-list>
          </erp-section>
        </div>
      }
    }
    @if (canReadMeasured()) {
      <erp-measured-definition />
    }
  `,
})
export class Manufacturing {
  readonly t = inject(Preferences).t;
  readonly format = inject(Values).format;
  readonly api = inject(ArticleApi);
  readonly canReadMeasured = computed(
    () => this.api.grant()?.permissions.includes(measuredReadGrant) ?? false,
  );
  readonly products = signal<PlanningProduct[]>([]);
  readonly pending = signal(false);
  readonly message = signal<Message | null>('busy');
  readonly feedback = computed(() => {
    const key = this.message();
    return key ? this.t()(key) : '';
  });
  readonly result = signal<MaterialPlan | null>(null);
  readonly form = new FormGroup({
    product: new FormControl('', { nonNullable: true }),
    pieces: new FormControl('10', { nonNullable: true }),
  });
  private readonly refresh = signal(0);
  private calculation?: AbortController;

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.clearPreview();
    });
    effect(() => {
      this.api.scopedContext();
      this.form.reset(undefined, { emitEvent: false });
    });
    effect((onCleanup) => {
      const allowed = this.api.canPlan();
      const headers = this.api.requestHeaders();
      this.refresh();
      this.clearPreview();
      this.products.set([]);
      if (!allowed) return;
      const active = new AbortController();
      onCleanup(() => {
        active.abort();
        this.calculation?.abort();
      });
      this.message.set('busy');
      void this.load(headers, active.signal);
    });
  }

  reload() {
    this.refresh.update((n) => n + 1);
  }

  private clearPreview() {
    this.calculation?.abort();
    this.pending.set(false);
    this.result.set(null);
    this.message.set(null);
  }

  private async load(headers: Record<string, string>, signal: AbortSignal) {
    try {
      const response = await fetchBomEvidence('/v1/manufacturing/products', {
        headers,
        signal,
      });
      const products =
        response.status === 200
          ? decodePlanningProducts(await readBoundedJson(response, 2_097_152))
          : null;
      if (signal.aborted) return;
      const first = products?.[0];
      if (!products || !first) {
        this.message.set(
          response.status === 401 || response.status === 403
            ? 'bomDenied'
            : products || response.status === 404
              ? 'planningEmpty'
              : 'planningUnavailable',
        );
        return;
      }
      const current = this.form.controls.product;
      if (
        !products.some(
          (item) => `${item.sku}/${item.revision}` === current.value,
        )
      ) {
        current.setValue(`${first.sku}/${first.revision}`, {
          emitEvent: false,
        });
      }
      this.message.set(null);
      this.products.set(products);
    } catch {
      if (!signal.aborted) this.message.set('planningUnavailable');
    }
  }

  async calculate() {
    if (this.pending() || !this.api.canPlan()) return;
    const { product, pieces } = this.form.getRawValue();
    const selected = this.products().find(
      (item) => `${item.sku}/${item.revision}` === product,
    );
    this.clearPreview();
    if (!selected) {
      this.message.set('planningMissing');
      return;
    }
    if (!validOutputPieces(pieces)) {
      this.message.set('planningInvalid');
      return;
    }
    const request = { sku: selected.sku, revision: selected.revision, pieces };
    const active = new AbortController();
    this.calculation = active;
    this.pending.set(true);
    this.message.set('busy');
    try {
      const response = await fetchBomEvidence(
        '/v1/manufacturing/requirements:preview',
        { headers: this.api.requestHeaders(), signal: active.signal },
        request,
      );
      const plan =
        response.status === 200
          ? decodeMaterialPlan(
              await readBoundedJson(response, 2_097_152),
              request,
            )
          : null;
      if (active.signal.aborted) return;
      this.result.set(plan);
      this.message.set(plan ? null : previewFailure(response.status));
    } catch {
      if (!active.signal.aborted) this.message.set('planningUnavailable');
    } finally {
      if (!active.signal.aborted) this.pending.set(false);
    }
  }
}

function previewFailure(status: number): Message {
  switch (status) {
    case 200:
      return 'planningMismatch';
    case 401:
    case 403:
      return 'bomDenied';
    case 404:
      return 'planningMissing';
    case 409:
      return 'planningConflict';
    case 422:
      return 'bomPreviewRejected';
    default:
      return 'planningUnavailable';
  }
}
