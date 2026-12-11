import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideCheck,
  LucideClipboardCheck,
  LucidePencil,
  LucideRotateCw,
  LucideX,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  assignmentRevision,
  classificationRoute,
  listClassification,
  maxAssignmentBytes,
  nominalFromInput,
  readAssignment,
  readClassificationRevision,
  sameAssignment,
  saveAssignment,
  type Assignment,
  type ClassificationPage,
  type ClassificationRead,
  type ClassificationReference,
  type Constraint,
  type Nominal,
  type ResolvedClass,
  type SavedAssignment,
} from './article-classification-api';
import { nominalLabel } from './article-classification-messages';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordLinkScope, recordScopeQuery } from './record-links';
import { Feedback, Section } from './ui';

type Slot = ResolvedClass['slots'][number];
type MultiSelectConstraint = Extract<Constraint, { type: 'multi_select' }>;
type Field = { slot: Slot; name: string } & (
  | {
      kind: 'scalar';
      constraint: Exclude<Constraint, MultiSelectConstraint>;
      control: FormControl<string>;
    }
  | {
      kind: 'multi_select';
      constraint: MultiSelectConstraint;
      control: FormControl<string[] | null>;
    }
);
interface Draft {
  reference: ClassificationReference;
  name: string;
  fields: Field[];
}

type WriteState =
  | { kind: 'editing' }
  | { kind: 'review' | 'saving'; reviewed: SavedAssignment }
  | {
      kind: 'recovery';
      reviewed: SavedAssignment;
      conflict: boolean;
      checking: boolean;
      read?: ClassificationRead<SavedAssignment>;
    }
  | { kind: 'complete'; revision: number; message: Message }
  | { kind: 'denied' | 'unsupported' };

function reference({
  class_id,
  class_revision,
}: Assignment): ClassificationReference {
  return { id: class_id, revision: class_revision };
}

@Component({
  selector: 'erp-article-assignment',
  imports: [
    Section,
    Feedback,
    ReactiveFormsModule,
    RouterLink,
    LucideArrowLeft,
    LucideArrowRight,
    LucideCheck,
    LucideClipboardCheck,
    LucidePencil,
    LucideRotateCw,
    LucideX,
  ],
  templateUrl: './article-assignment.html',
  styles: `
    :host {
      display: block;
      overflow-wrap: anywhere;
    }
    .fields {
      display: grid;
      gap: var(--space-3);
    }
    .fields small {
      display: block;
    }
    .fields fieldset {
      min-inline-size: 0;
    }
    .choice {
      display: block;
    }
    select {
      max-inline-size: 100%;
    }
    dd {
      white-space: pre-wrap;
    }
  `,
})
export class ArticleAssignmentSection {
  readonly articleId = input.required<string>();
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap, {
    requireSync: true,
  });
  protected readonly exact = computed(() => this.query().has('assignment'));
  private readonly exactRevision = computed(() => {
    const [value, ...duplicates] = this.query().getAll('assignment');
    return duplicates.length ? null : assignmentRevision(value ?? null);
  });
  private readonly context = computed(() => ({
    scope: this.api.scopedContext(),
    articleId: this.articleId(),
    query: this.query(),
    allowed: this.api.canReadClassification(),
  }));
  protected readonly invalidLink = computed(() => {
    const scope = recordLinkScope(this.query());
    return (
      this.exact() && (!this.exactRevision() || !scope || scope === 'invalid')
    );
  });
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly scopeLabel = computed(() => {
    const grant = this.api.grant();
    return grant ? this.api.scopeLabel(grant) : '';
  });
  protected readonly classRoute = classificationRoute;
  protected readonly canWrite = computed(
    () => !this.exact() && this.api.canAssignClassification(),
  );
  private readonly current = signal<ClassificationRead<SavedAssignment> | null>(
    null,
  );
  protected readonly saved = computed(() => {
    const result = this.current();
    return result?.kind === 'ready' ? result.value : null;
  });
  protected readonly savedClass =
    signal<ClassificationRead<ResolvedClass> | null>(null);
  protected readonly savedReference = computed(() => {
    const saved = this.saved();
    return saved ? reference(saved.assignment) : null;
  });
  protected readonly nextRevision = computed(() =>
    assignmentRevision(String((this.saved()?.revision ?? 0) + 1)),
  );
  protected readonly readMessage = computed<Message>(() => {
    if (this.invalidLink()) return 'assignmentInvalidLink';
    switch (this.current()?.kind) {
      case 'ready':
        return 'loaded';
      case 'unknown':
        return this.exact() ? 'assignmentRevisionMissing' : 'assignmentNone';
      case 'denied':
        return 'classificationDenied';
      case 'unsupported':
        return 'classificationUnsupported';
      case 'unavailable':
      case 'incompatible':
        return 'classificationUnavailable';
      default:
        return 'busy';
    }
  });
  protected readonly canStart = computed(
    () =>
      this.canWrite() &&
      (this.current()?.kind === 'unknown' ||
        (this.current()?.kind === 'ready' &&
          this.savedClass()?.kind === 'ready' &&
          this.savedSlotsResolved())),
  );
  protected readonly savedSlotsResolved = computed(() => {
    const schema = this.savedClass();
    return (
      schema?.kind === 'ready' &&
      schema.value.slots.every(({ definition }) => definition.kind === 'ready')
    );
  });
  protected readonly editorOpen = signal(false);
  protected readonly page =
    signal<ClassificationRead<ClassificationPage> | null>(null);
  private after: string | null = null;
  private previous: (string | null)[] = [];
  protected readonly hasPrevious = signal(false);
  protected readonly classOptions = computed(() => {
    const page = this.page();
    const pin = this.savedReference();
    return page?.kind === 'ready'
      ? page.value.items.flatMap((item) =>
          item.kind === 'class' &&
          (!pin || (item.id === pin.id && item.revision > pin.revision))
            ? [item]
            : [],
        )
      : [];
  });
  protected readonly classChoice = new FormControl('', { nonNullable: true });
  protected readonly draft = signal<Draft | null>(null);
  protected readonly schemaNotice = signal<Message | null>(null);
  protected readonly formNotice = signal<Message | null>(null);
  private readonly write = signal<WriteState>({ kind: 'editing' });
  protected readonly writeState = this.write.asReadonly();
  protected readonly reviewRows = computed(() => {
    const draft = this.draft();
    const write = this.write();
    return draft && write.kind === 'review'
      ? draft.fields.map(({ slot, name }) => ({
          label: name,
          value: this.valueLabel(write.reviewed.assignment, slot.id),
        }))
      : [];
  });
  private readonly focusTarget =
    viewChild<ElementRef<HTMLElement>>('actionHeading');
  private readonly classHeading =
    viewChild<ElementRef<HTMLHeadingElement>>('classHeading');
  private readonly readVersion = signal(0);
  private active?: {
    controller: AbortController;
    context: ReturnType<ArticleAssignmentSection['context']>;
  };

  constructor() {
    inject(DestroyRef).onDestroy(() => this.active?.controller.abort());
    effect((onCleanup) => {
      const context = this.context();
      this.readVersion();
      this.current.set(null);
      this.savedClass.set(null);
      this.editorOpen.set(false);
      this.draft.set(null);
      this.page.set(null);
      this.classChoice.reset();
      this.schemaNotice.set(null);
      this.formNotice.set(null);
      this.write.set({ kind: 'editing' });
      if (
        !context.allowed ||
        this.invalidLink() ||
        !this.api.credentialStillCurrent()
      )
        return;
      const controller = new AbortController();
      this.active = { controller, context };
      onCleanup(() => controller.abort());
      const headers = this.api.requestHeaders();
      void (async () => {
        const result = await readAssignment(
          headers,
          controller.signal,
          context.articleId,
          this.exactRevision(),
        );
        if (!this.isCurrent(context, controller)) return;
        this.current.set(result);
        if (result.kind !== 'ready') return;
        const schema = await readClassificationRevision(
          headers,
          controller.signal,
          reference(result.value.assignment),
        );
        if (this.isCurrent(context, controller)) this.savedClass.set(schema);
      })();
    });
  }

  protected valueLabel(assignment: Assignment, slotId: string): string {
    const nominal = assignment.values.find(
      ({ attribute_id }) => attribute_id === slotId,
    )?.nominal;
    return nominal
      ? nominalLabel(nominal, this.t())
      : this.t()('assignmentUnknownValue');
  }

  protected schemaFailure(
    kind: Exclude<ClassificationRead<unknown>['kind'], 'ready'>,
  ): Message {
    if (kind === 'denied') return 'classificationDenied';
    if (kind === 'unsupported') return 'classificationUnsupported';
    return 'classificationUnavailable';
  }

  protected exactQuery(revision: number) {
    return { ...this.scopeQuery(), assignment: revision };
  }

  protected reload() {
    this.focusTarget()?.nativeElement.focus();
    this.active?.controller.abort();
    this.readVersion.update((version) => version + 1);
  }

  protected start() {
    if (!this.canStart() || !this.nextRevision() || this.editorOpen()) return;
    this.editorOpen.set(true);
    this.previous = [];
    this.hasPrevious.set(false);
    this.after = null;
    this.editSavedClass();
    void this.loadPage();
    this.focusTarget()?.nativeElement.focus();
  }

  protected editSavedClass() {
    const pin = this.savedReference();
    const schema = this.savedClass();
    if (pin && schema?.kind === 'ready') this.setDraft(pin, schema.value);
  }

  protected async loadPage(direction?: 'next' | 'previous') {
    const active = this.activeSession();
    if (!active || !this.canWrite() || !this.editorOpen()) return;
    const { controller, context } = active;
    if (direction === 'next') {
      const page = this.page();
      if (page?.kind !== 'ready' || !page.value.next) return;
      this.previous.push(this.after);
      this.after = page.value.next;
    } else if (direction === 'previous') {
      if (!this.previous.length) return;
      this.after = this.previous.pop() ?? null;
    }
    this.hasPrevious.set(this.previous.length > 0);
    this.classHeading()?.nativeElement.focus();
    this.classChoice.reset();
    this.page.set(null);
    const page = await listClassification(
      this.api.requestHeaders(),
      controller.signal,
      'classes',
      '',
      this.after,
    );
    if (this.isCurrent(context, controller)) this.page.set(page);
  }

  protected async selectClass() {
    const chosen = this.classOptions().find(
      ({ id }) => id === this.classChoice.value,
    );
    const active = this.activeSession();
    if (
      !chosen ||
      !active ||
      !this.canWrite() ||
      this.write().kind !== 'editing' ||
      this.schemaNotice() === 'busy'
    )
      return;
    const { controller, context } = active;
    const { id, revision } = chosen;
    this.draft.set(null);
    this.formNotice.set(null);
    this.schemaNotice.set('busy');
    const schema = await readClassificationRevision(
      this.api.requestHeaders(),
      controller.signal,
      { id, revision },
    );
    if (!this.isCurrent(context, controller)) return;
    if (schema.kind === 'ready') this.setDraft({ id, revision }, schema.value);
    else this.schemaNotice.set(this.schemaFailure(schema.kind));
  }

  private setDraft(pin: ClassificationReference, schema: ResolvedClass) {
    const fields: Field[] = [];
    const saved = this.saved()?.assignment;
    for (const slot of schema.slots) {
      if (slot.definition.kind !== 'ready') {
        this.schemaNotice.set('classificationPartial');
        return;
      }
      const { name, constraint } = slot.definition.value;
      const nominal = saved?.values.find(
        ({ attribute_id }) => attribute_id === slot.id,
      )?.nominal;
      if (constraint.type === 'multi_select') {
        const control = new FormControl<string[] | null>(
          nominal?.type === 'multi_select' ? nominal.values : null,
          {
            validators: [
              ({ value }) => {
                if (value === null)
                  return slot.required ? { required: true } : null;
                return Array.isArray(value) &&
                  value.length <= constraint.max_selections &&
                  value.every(
                    (id: unknown) =>
                      typeof id === 'string' &&
                      constraint.allowed_ids.includes(id),
                  )
                  ? null
                  : { nominal: true };
              },
            ],
          },
        );
        fields.push({ kind: 'multi_select', slot, name, constraint, control });
        continue;
      }
      const control = new FormControl(
        nominal && nominal.type !== 'multi_select' ? String(nominal.value) : '',
        {
          nonNullable: true,
          validators: [
            ...(slot.required ? [Validators.required] : []),
            ({ value }) =>
              typeof value === 'string' &&
              (value === '' || nominalFromInput(constraint, value))
                ? null
                : { nominal: true },
          ],
        },
      );
      fields.push({ kind: 'scalar', slot, name, constraint, control });
    }
    this.schemaNotice.set(null);
    this.formNotice.set(null);
    this.draft.set({ reference: pin, name: schema.name, fields });
  }

  protected recordSelection(
    control: FormControl<string[] | null>,
    known: boolean,
  ) {
    control.setValue(known ? [] : null);
    control.markAsTouched();
  }

  protected selectChoice(
    control: FormControl<string[] | null>,
    choice: string,
    checked: boolean,
  ) {
    const values = control.value;
    if (values === null) return;
    control.setValue(
      checked
        ? [...values, choice].sort()
        : values.filter((id) => id !== choice),
    );
    control.markAsTouched();
  }

  protected review(form: HTMLFormElement) {
    const draft = this.draft();
    const revision = this.nextRevision();
    if (
      !draft ||
      !revision ||
      !this.canWrite() ||
      this.write().kind !== 'editing'
    )
      return;
    this.formNotice.set(null);
    for (const { control } of draft.fields) control.markAsTouched();
    const invalid = draft.fields.find(({ control }) => control.invalid);
    if (invalid) {
      form
        .querySelector<HTMLElement>(`[id="nominal-${invalid.slot.id}"]`)
        ?.focus();
      return;
    }
    const values: Assignment['values'] = [];
    for (const field of draft.fields) {
      const nominal: Nominal | null =
        field.kind === 'scalar'
          ? nominalFromInput(field.constraint, field.control.value)
          : field.control.value === null
            ? null
            : { type: 'multi_select', values: field.control.value };
      if (nominal) values.push({ attribute_id: field.slot.id, nominal });
    }
    const assignment: Assignment = {
      class_id: draft.reference.id,
      class_revision: draft.reference.revision,
      values,
    };
    if (
      new TextEncoder().encode(JSON.stringify(assignment)).length >
      maxAssignmentBytes
    ) {
      this.formNotice.set('assignmentTooLarge');
      return;
    }
    this.write.set({ kind: 'review', reviewed: { revision, assignment } });
    this.focusTarget()?.nativeElement.focus();
  }

  protected back() {
    if (this.write().kind !== 'review') return;
    this.write.set({ kind: 'editing' });
    this.focusTarget()?.nativeElement.focus();
  }

  protected async apply() {
    const state = this.write();
    const active = this.activeSession();
    const draft = this.draft();
    if (!active || !draft || state.kind !== 'review' || !this.canWrite())
      return;
    const { controller, context } = active;
    const { reviewed } = state;
    this.write.set({ kind: 'saving', reviewed });
    this.focusTarget()?.nativeElement.focus();
    const result = await saveAssignment(
      this.api.requestHeaders(),
      controller.signal,
      context.articleId,
      reviewed,
      new Set(draft.fields.map(({ constraint }) => constraint.type)),
    );
    if (!this.isCurrent(context, controller)) return;
    switch (result) {
      case 'saved':
        this.write.set({
          kind: 'complete',
          revision: reviewed.revision,
          message: 'assignmentSaved',
        });
        return;
      case 'denied':
      case 'unsupported':
        this.write.set({ kind: result });
        return;
      case 'invalid':
      case 'outsideBounds':
        this.formNotice.set(
          result === 'outsideBounds'
            ? 'assignmentOutsideBounds'
            : 'assignmentRejected',
        );
        this.write.set({ kind: 'editing' });
        return;
      case 'conflict':
      case 'uncertain':
        this.write.set({
          kind: 'recovery',
          reviewed,
          conflict: result === 'conflict',
          checking: false,
        });
        await this.checkExact();
    }
  }

  protected async checkExact() {
    const state = this.write();
    const active = this.activeSession();
    if (
      !active ||
      state.kind !== 'recovery' ||
      state.checking ||
      state.read?.kind === 'ready'
    )
      return;
    const { controller, context } = active;
    this.write.set({ ...state, checking: true });
    this.focusTarget()?.nativeElement.focus();
    const read = await readAssignment(
      this.api.requestHeaders(),
      controller.signal,
      context.articleId,
      state.reviewed.revision,
    );
    if (!this.isCurrent(context, controller)) return;
    if (
      read.kind === 'ready' &&
      sameAssignment(read.value.assignment, state.reviewed.assignment)
    )
      this.write.set({
        kind: 'complete',
        revision: read.value.revision,
        message: 'assignmentMatching',
      });
    else this.write.set({ ...state, checking: false, read });
  }

  private activeSession() {
    const active = this.active;
    return active && this.isCurrent(active.context, active.controller)
      ? active
      : null;
  }

  private isCurrent(
    context: ReturnType<ArticleAssignmentSection['context']>,
    controller: AbortController,
  ) {
    return (
      !controller.signal.aborted &&
      this.context() === context &&
      this.api.credentialStillCurrent()
    );
  }
}
