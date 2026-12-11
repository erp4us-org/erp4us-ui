import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideCheck,
  LucideFileCheck,
  LucideList,
  LucidePlus,
  LucideRotateCw,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  attributeLocales,
  classificationAttributesRoute,
  createClassificationAttribute,
  decodeAttributeConstraint,
  maxClassificationWriteBytes,
  nominalFromInput,
  validClassificationName,
  validClassificationTranslation,
  verifyAttributeProposal,
  type AttributeProposal,
  type ClassificationLocale,
} from './article-classification-api';
import { classificationAuthoringAccess } from './classification-authoring-access';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { Feedback, PageHeading } from './ui';

type ReviewState =
  | 'review'
  | 'applying'
  | 'checking'
  | 'matching'
  | 'different'
  | 'unknown'
  | 'readDenied'
  | 'writeDenied'
  | 'invertedRange'
  | 'unregisteredUnit'
  | 'invalid';

interface Review {
  proposal: AttributeProposal;
  state: ReviewState;
  acknowledged: boolean;
}

const field = () => new FormControl('', { nonNullable: true });
const translationFields = () =>
  new FormGroup({ label: field(), synonyms: field() });

@Component({
  imports: [
    ReactiveFormsModule,
    RouterLink,
    Feedback,
    PageHeading,
    LucideArrowLeft,
    LucideCheck,
    LucideFileCheck,
    LucideList,
    LucidePlus,
    LucideRotateCw,
  ],
  templateUrl: './create-article-attribute.html',
  styles: `
    form,
    fieldset {
      display: grid;
      gap: var(--space-3);
    }
    fieldset {
      min-inline-size: 0;
    }
    label,
    small {
      display: block;
    }
    textarea,
    input,
    select {
      max-inline-size: 100%;
    }
    section,
    code,
    pre {
      overflow-wrap: anywhere;
    }
    pre {
      white-space: pre-wrap;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-block-start: var(--space-3);
    }
  `,
})
export class CreateArticleAttribute {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly attributesRoute = classificationAttributesRoute;
  protected readonly locales = attributeLocales;
  protected readonly grant = this.api.grant;
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.grant()),
  );
  private readonly access = classificationAuthoringAccess(
    'attributeCreateSignIn',
  );
  protected readonly accessError = this.access.accessError;
  protected readonly linkedScopeLabel = this.access.linkedScopeLabel;
  private readonly context = computed(() => ({
    scope: this.api.scopedContext(),
    linkedScope: this.access.linkedScope(),
    error: this.accessError(),
  }));
  private lifetime: AbortController | null = null;
  protected readonly review = linkedSignal({
    source: this.context,
    computation: (): Review | null => null,
  });
  protected readonly error = signal<{ field: string; message: Message } | null>(
    null,
  );
  protected readonly form = new FormGroup({
    name: field(),
    type: new FormControl('text', { nonNullable: true }),
    unit: field(),
    min: field(),
    max: field(),
    choices: field(),
    maxSelections: field(),
    de: translationFields(),
    en: translationFields(),
  });
  protected readonly typeLabel = {
    text: 'classificationText',
    integer: 'classificationInteger',
    decimal: 'classificationDecimal',
    enum: 'classificationEnum',
    boolean: 'classificationBoolean',
    multi_select: 'classificationMultiSelect',
  } as const;
  protected readonly types = Object.entries(this.typeLabel);
  protected readonly endpoints = [
    { field: 'min', label: 'attributeRangeMin' },
    { field: 'max', label: 'attributeRangeMax' },
  ] as const;
  protected readonly feedback: Record<ReviewState, Message> = {
    review: 'attributeReviewHint',
    applying: 'busy',
    checking: 'busy',
    matching: 'attributeMatching',
    different: 'attributeDifferent',
    unknown: 'attributeUnknown',
    readDenied: 'attributeReadDenied',
    writeDenied: 'classificationDenied',
    invertedRange: 'attributeInvertedRange',
    unregisteredUnit: 'attributeUnregisteredUnit',
    invalid: 'attributeRejected',
  };
  private readonly reviewHeading =
    viewChild<ElementRef<HTMLElement>>('reviewHeading');
  private readonly nameInput =
    viewChild<ElementRef<HTMLInputElement>>('nameInput');
  private readonly focusTarget = signal<'form' | 'review' | null>(null);

  constructor() {
    effect((onCleanup) => {
      this.context();
      this.form.reset();
      this.error.set(null);
      this.focusTarget.set(null);
      const controller = new AbortController();
      this.lifetime = controller;
      onCleanup(() => controller.abort());
    });
    effect(() => {
      const target = this.focusTarget();
      const element =
        target === 'review' ? this.reviewHeading() : this.nameInput();
      if (target && element) {
        element.nativeElement.focus();
        this.focusTarget.set(null);
      }
    });
  }

  protected edit(reset: boolean) {
    this.review.set(null);
    if (reset) this.form.reset();
    this.focusTarget.set('form');
  }

  protected prepare(formElement: HTMLFormElement) {
    if (
      this.accessError() ||
      this.review() ||
      !this.api.credentialStillCurrent()
    )
      return;
    const { name, type, unit, choices, maxSelections, min, max, de, en } =
      this.form.getRawValue();
    const reject = (field: string, message: Message) => {
      this.error.set({ field, message });
      formElement.querySelector<HTMLElement>(`#${field}`)?.focus();
    };
    if (!validClassificationName(name))
      return reject('attribute-name', 'classificationInvalidName');

    const allowedIds =
      type === 'multi_select' ? choices.split('\n').sort() : [];
    if (
      type === 'multi_select' &&
      !decodeAttributeConstraint({
        type,
        allowed_ids: allowedIds,
        max_selections: 1,
      })
    )
      return reject('attribute-choices', 'attributeChoiceIdsHint');

    const wireConstraint =
      type === 'decimal'
        ? { type, unit }
        : type === 'enum'
          ? { type, allowed_values: choices.split('\n') }
          : type === 'multi_select'
            ? {
                type,
                allowed_ids: allowedIds,
                max_selections: /^[1-8]$/u.test(maxSelections)
                  ? Number(maxSelections)
                  : 0,
              }
            : { type };
    let constraint = decodeAttributeConstraint(wireConstraint);
    if (!constraint && type === 'multi_select')
      return reject('attribute-max-selections', 'attributeMaxSelectionsHint');
    if (!constraint)
      return type === 'decimal'
        ? reject('attribute-unit', 'attributeInvalidUnit')
        : reject('attribute-choices', 'attributeInvalidChoices');

    if (
      (constraint.type === 'integer' || constraint.type === 'decimal') &&
      (min !== '' || max !== '')
    ) {
      // Check input syntax here; Master Data checks ordering on Apply.
      const lower = nominalFromInput(constraint, min);
      const upper = nominalFromInput(constraint, max);
      const hint =
        constraint.type === 'integer'
          ? 'attributeIntegerBoundsHint'
          : 'attributeDecimalBoundsHint';
      if (!lower)
        return reject('attribute-min', min ? hint : 'attributeBothBounds');
      if (!upper)
        return reject('attribute-max', max ? hint : 'attributeBothBounds');
      if (
        constraint.type === 'integer' &&
        lower.type === 'integer' &&
        upper.type === 'integer'
      )
        constraint = {
          ...constraint,
          range: { min: lower.value, max: upper.value },
        };
      if (
        constraint.type === 'decimal' &&
        lower.type === 'decimal' &&
        upper.type === 'decimal'
      )
        constraint = {
          ...constraint,
          range: { min: lower.value, max: upper.value },
        };
    }

    const inputs = { de, en };
    const localizations: AttributeProposal['localizations'] = {};
    for (const locale of this.locales) {
      const { label, synonyms } = inputs[locale];
      if (label === '' && synonyms === '') continue;
      if (!validClassificationName(label))
        return reject(`attribute-label-${locale}`, 'attributeInvalidLabel');
      const translation = validClassificationTranslation(
        label,
        synonyms === '' ? [] : synonyms.split('\n'),
      );
      if (!translation)
        return reject(
          `attribute-synonyms-${locale}`,
          'attributeInvalidSynonyms',
        );
      localizations[locale] = translation;
    }
    const body = JSON.stringify({
      name,
      constraint: constraint.type === 'enum' ? wireConstraint : constraint,
      ...(Object.keys(localizations).length ? { localizations } : {}),
    });
    if (new TextEncoder().encode(body).length > maxClassificationWriteBytes)
      return reject('attribute-review', 'assignmentTooLarge');

    this.error.set(null);
    this.review.set({
      state: 'review',
      acknowledged: false,
      proposal: {
        id: crypto.randomUUID(),
        body,
        definition: { name, constraint },
        localizations,
      },
    });
    this.focusTarget.set('review');
  }

  protected localeLabel(locale: ClassificationLocale): Message {
    return locale === 'de' ? 'attributeGerman' : 'attributeEnglish';
  }

  protected async applyOrCheck() {
    const review = this.review();
    const context = this.context();
    const signal = this.lifetime?.signal;
    if (
      !review ||
      context.error ||
      !signal ||
      signal.aborted ||
      !this.api.credentialStillCurrent() ||
      !['review', 'unknown', 'readDenied'].includes(review.state)
    )
      return;
    const headers = this.api.requestHeaders();
    const current = () =>
      !signal.aborted &&
      context === this.context() &&
      this.api.credentialStillCurrent();
    let acknowledged = review.acknowledged;
    const update = (state: ReviewState) => {
      this.review.set({ ...review, state, acknowledged });
      this.focusTarget.set('review');
    };

    if (review.state === 'review') {
      update('applying');
      const result = await createClassificationAttribute(
        headers,
        signal,
        review.proposal,
      );
      if (!current()) return;
      if (
        result !== 'accepted' &&
        result !== 'conflict' &&
        result !== 'uncertain'
      ) {
        update(result === 'denied' ? 'writeDenied' : result);
        return;
      }
      acknowledged = result === 'accepted';
    }
    update('checking');
    const result = await verifyAttributeProposal(
      headers,
      signal,
      review.proposal,
      acknowledged,
    );
    if (current()) update(result === 'denied' ? 'readDenied' : result);
  }
}
