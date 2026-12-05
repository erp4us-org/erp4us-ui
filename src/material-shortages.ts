import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideListChecks } from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  exactPlan,
  readFrozenShortages,
  type PlanSelection,
  type ShortageResult,
} from './material-shortages-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback, PageHeading } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

type RequestState = { kind: 'busy' } | ShortageResult;
const notices: Record<RequestState['kind'], Message> = {
  busy: 'busy',
  historical: 'shortagesLoaded',
  denied: 'shortagesDenied',
  missing: 'shortagesMissing',
  stale: 'shortagesStale',
  unavailable: 'shortagesUnavailable',
};

@Component({
  imports: [
    Feedback,
    LucideArrowLeft,
    LucideListChecks,
    PageHeading,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './material-shortages.html',
  styles: `
    form,
    .shortage-results,
    .source {
      max-inline-size: 46rem;
    }
    form label {
      display: block;
    }
    form input {
      inline-size: min(100%, 28rem);
    }
    .shortage-results,
    .source {
      overflow-wrap: anywhere;
    }
  `,
})
export class MaterialShortages {
  private readonly api = inject(ArticleApi);
  private readonly navigation = inject(WorkspaceGoalNavigation);
  readonly prefs = inject(Preferences);
  readonly t = this.prefs.t;
  readonly scope = computed(() => {
    const grant = this.api.grant();
    return grant ? this.api.scopeLabel(grant) : '';
  });
  readonly allowed = computed(() =>
    this.navigation.hasDestination('shortages'),
  );
  readonly canOpenSource = this.api.canReadReservation;
  readonly idPattern =
    '(?!00000000-0000-0000-0000-000000000000$)[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
  readonly fields = [
    { key: 'order', label: 'shortagesOrderId' },
    { key: 'line', label: 'shortagesLineId' },
    { key: 'plan', label: 'shortagesPlanId' },
  ] as const;
  readonly form = new FormGroup({
    order: new FormControl('', { nonNullable: true }),
    line: new FormControl('', { nonNullable: true }),
    plan: new FormControl('', { nonNullable: true }),
  });
  private inputContext = this.api.scopedContext();
  private pending?: AbortController;
  private readonly request = signal<{
    context: ReturnType<ArticleApi['scopedContext']>;
    selection: PlanSelection;
    state: RequestState;
  } | null>(null);
  private readonly invalid = signal(false);
  readonly active = computed(() => {
    const request = this.request();
    return this.allowed() && request?.context === this.api.scopedContext()
      ? request
      : null;
  });
  readonly notice = computed(() => {
    if (!this.allowed()) return 'shortagesDenied';
    const state = this.active()?.state;
    return this.invalid()
      ? 'shortagesExactIds'
      : state
        ? notices[state.kind]
        : null;
  });
  readonly sourceLink = computed(() => {
    const selection = this.active()?.selection;
    return this.canOpenSource() && selection
      ? ['/sales/orders', selection.order, 'reservations', selection.line]
      : null;
  });
  private readonly dateFormat = computed(
    () =>
      new Intl.DateTimeFormat(
        this.prefs.locale() === 'de' ? 'de-DE' : 'en-US',
        {
          dateStyle: 'medium',
          timeStyle: 'long',
          timeZone: 'UTC',
        },
      ),
  );
  private readonly quantityFormat = computed(
    () =>
      new Intl.NumberFormat(this.prefs.locale() === 'de' ? 'de-DE' : 'en-US'),
  );

  constructor() {
    const route = inject(ActivatedRoute);
    inject(DestroyRef).onDestroy(() => this.pending?.abort());
    effect(() => {
      if (this.api.scopedContext() !== this.inputContext || !this.allowed())
        this.clear();
    });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.pending?.abort();
      this.request.set(null);
      this.invalid.set(false);
    });
    route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      if (!params.has('plan') || !this.allowed()) return;
      this.open(
        exactPlan(params.get('order'), params.get('line'), params.get('plan')),
      );
    });
    this.navigation.incoming.pipe(takeUntilDestroyed()).subscribe((goal) => {
      if (goal?.kind === 'shortages') {
        this.clear();
        if (goal.selection) this.open(goal.selection);
      }
    });
  }

  submit() {
    const { order, line, plan } = this.form.getRawValue();
    this.open(exactPlan(order, line, plan));
  }

  formatDate(timestamp: string): string {
    return this.dateFormat().format(Date.parse(timestamp));
  }

  formatQuantity(pieces: string): string {
    return this.quantityFormat().format(Number(pieces));
  }

  private clear() {
    this.pending?.abort();
    this.request.set(null);
    this.invalid.set(false);
    this.form.reset(undefined, { emitEvent: false });
    this.inputContext = this.api.scopedContext();
  }

  private open(selection: PlanSelection | null) {
    if (!this.allowed()) return;
    this.pending?.abort();
    this.request.set(null);
    this.invalid.set(!selection);
    if (!selection) return;
    this.inputContext = this.api.scopedContext();
    this.form.setValue(selection, { emitEvent: false });
    const controller = new AbortController();
    this.pending = controller;
    const context = this.inputContext;
    this.request.set({ context, selection, state: { kind: 'busy' } });
    void readFrozenShortages(
      selection,
      this.api.requestHeaders(),
      controller.signal,
    )
      .catch((): ShortageResult => ({ kind: 'unavailable' }))
      .then((state) => {
        if (
          !controller.signal.aborted &&
          context === this.api.scopedContext() &&
          this.allowed()
        )
          this.request.set({ context, selection, state });
      });
  }
}
