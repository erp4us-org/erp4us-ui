import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
  type OnInit,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  LucidePencil,
  LucideRefreshCw,
  LucideSave,
  LucideSearch,
  LucideX,
} from '@lucide/angular';
import { ArticleApi, isArticleId } from './article-api';
import {
  ArticleUnitRolesApi,
  isPositiveUnitDecimal,
  matchesUnitRoleChange,
  type ArticlePackRule,
  type ArticleUnitRoles,
  type ReviseArticleUnitRoles,
} from './article-unit-roles-api';
import { BusinessReferenceSelect } from './business-reference-select';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback, Section } from './ui';

type RolesState =
  | { kind: 'ready'; value: ArticleUnitRoles }
  | { kind: 'loading' | 'missing' | 'denied' | 'unavailable' | 'refresh' };

type PackState =
  Awaited<ReturnType<ArticleUnitRolesApi['pack']>> | { kind: 'loading' };
type PurchaseMode = 'stock' | 'pinned' | 'current';
const field = () => new FormControl('', { nonNullable: true });

@Component({
  selector: 'erp-article-unit-roles',
  imports: [
    Feedback,
    Section,
    ReactiveFormsModule,
    BusinessReferenceSelect,
    LucidePencil,
    LucideRefreshCw,
    LucideSave,
    LucideSearch,
    LucideX,
  ],
  templateUrl: './article-unit-roles.html',
  styles: `
    erp-business-reference-select {
      display: block;
    }
    select,
    input {
      max-inline-size: 100%;
    }
    input[type='checkbox'] {
      inline-size: auto;
      min-block-size: auto;
    }
    fieldset,
    .actions {
      margin-block: var(--space-3);
    }
  `,
})
export class ArticleUnitRolesSection implements OnInit {
  readonly articleId = input.required<string>();
  readonly api = inject(ArticleUnitRolesApi);
  private readonly session = inject(ArticleApi);
  private readonly prefs = inject(Preferences);
  readonly t = this.prefs.t;
  private readonly context = this.session.scopedContext();
  readonly inContext = computed(
    () =>
      this.session.scopedContext() === this.context &&
      this.session.freshCredential(),
  );
  private readonly lifetime = new AbortController();
  private draft?: AbortController;
  private uncertainCommand?: ReviseArticleUnitRoles;
  private readonly statusArea =
    viewChild.required<ElementRef<HTMLElement>>('statusArea');
  private readonly editorHeading =
    viewChild<ElementRef<HTMLElement>>('editorHeading');
  private readonly editButton =
    viewChild<ElementRef<HTMLButtonElement>>('editButton');

  readonly state = signal<RolesState>({ kind: 'loading' });
  readonly roles = computed(() => {
    const state = this.state();
    return state.kind === 'ready' ? state.value : null;
  });
  readonly editing = signal(false);
  readonly saving = signal(false);
  readonly notice = signal<Message | null>(null);
  readonly pack = signal<PackState>({ kind: 'loading' });
  readonly lookup = signal<Message | null>(null);
  readonly foundUnit = signal('');
  readonly unitOptions = signal<{ id: string; code: string }[]>([]);
  readonly unitId = field();
  readonly form = new FormGroup({
    stockUnit: field(),
    stockIncrement: field(),
    purchaseMode: new FormControl<PurchaseMode>('stock', { nonNullable: true }),
    purchaseIncrement: field(),
    salesOverride: new FormControl(false, { nonNullable: true }),
    salesUnit: field(),
    salesIncrement: field(),
    salesFactor: field(),
  });

  readonly canEdit = computed(() => {
    const { kind } = this.state();
    return (
      (kind === 'missing' || kind === 'ready') &&
      this.api.allowed('read') &&
      this.api.allowed('write') &&
      this.inContext()
    );
  });
  readonly status = computed<Message | null>(() => {
    if (!this.inContext() || !this.api.allowed('read'))
      return 'unitRolesDenied';
    const messages = {
      loading: 'unitRolesLoading',
      missing: 'unitRolesMissing',
      denied: 'unitRolesDenied',
      unavailable: 'unitRolesUnavailable',
      ready: null,
      refresh: null,
    } as const;
    return this.notice() ?? messages[this.state().kind];
  });
  readonly statusTone = computed(() => {
    switch (this.status()) {
      case 'unitRolesSaved':
      case 'unitRolesReadbackMatches':
        return 'success';
      case 'unitRolesLoading':
      case 'unitRolesSaving':
      case 'unitRolesMissing':
      case null:
        return 'neutral';
      default:
        return 'error';
    }
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.lifetime.abort();
      this.draft?.abort();
    });
  }

  ngOnInit() {
    void this.load();
  }

  async load(focus = false) {
    if (!this.current()) return;
    if (focus) this.statusArea().nativeElement.focus();
    this.notice.set(null);
    this.state.set({ kind: 'loading' });
    const result = await this.api.read(this.articleId(), this.lifetime.signal);
    if (!this.current()) return;
    switch (result.kind) {
      case 'ready':
        this.state.set(result);
        if (this.uncertainCommand) {
          this.notice.set(
            matchesUnitRoleChange(result.value, this.uncertainCommand)
              ? 'unitRolesReadbackMatches'
              : 'unitRolesReadbackDiffers',
          );
          this.uncertainCommand = undefined;
        }
        break;
      case 'missing':
        if (this.uncertainCommand) {
          this.notice.set('unitRolesReadbackMissing');
          this.uncertainCommand = undefined;
        }
        this.state.set({ kind: result.kind });
        break;
      case 'denied':
        this.state.set({ kind: result.kind });
        break;
      default:
        this.state.set({ kind: 'unavailable' });
    }
  }

  edit() {
    if (!this.canEdit() || !this.current() || this.editing()) return;
    const roles = this.roles();
    const salesOverride = !!roles && roles.sales.unit !== roles.stock.unit;
    const units = roles
      ? Array.from(new Set([roles.stock.unit, roles.sales.unit]))
      : [];
    this.unitOptions.set(units.map((code) => ({ id: code, code })));
    this.unitId.reset('');
    this.lookup.set(null);
    this.notice.set(null);
    this.form.reset({
      stockUnit: roles?.stock.unit ?? '',
      stockIncrement: this.decimal(roles?.stock.increment ?? ''),
      purchaseMode: roles?.purchase_pack_rule ? 'pinned' : 'stock',
      purchaseIncrement: this.decimal(roles?.purchase.increment ?? ''),
      salesOverride,
      salesUnit: salesOverride ? roles.sales.unit : '',
      salesIncrement: salesOverride ? this.decimal(roles.sales.increment) : '',
      salesFactor: salesOverride
        ? this.decimal(roles.sales.stock_per_unit)
        : '',
    });
    this.editing.set(true);
    this.draft = new AbortController();
    void this.readPack();
    requestAnimationFrame(() => this.editorHeading()?.nativeElement.focus());
  }

  cancel() {
    if (this.saving()) return;
    this.closeEditor();
    this.notice.set(null);
    requestAnimationFrame(() => this.editButton()?.nativeElement.focus());
  }

  async readPack() {
    const signal = this.draft?.signal;
    if (!signal || !this.current(signal)) return;
    this.pack.set({ kind: 'loading' });
    const result = await this.api.pack(this.articleId(), signal);
    if (this.current(signal)) this.pack.set(result);
  }

  async findUnit() {
    const signal = this.draft?.signal;
    if (
      !signal ||
      !this.current(signal) ||
      this.saving() ||
      this.lookup() === 'unitLookupPending'
    )
      return;
    const id = this.unitId.value.trim();
    if (!isArticleId(id)) {
      this.lookup.set('unitLookupInvalid');
      return;
    }
    this.lookup.set('unitLookupPending');
    const result = await this.api.unit(id, signal);
    if (!this.current(signal)) return;
    if (result.kind === 'ready') {
      const code = result.value;
      if (!this.hasUnit(code))
        this.unitOptions.update((units) => [...units, { id: code, code }]);
      this.foundUnit.set(code);
      this.lookup.set('unitLookupVerified');
    } else {
      const failures = {
        denied: 'unitLookupDenied',
        missing: 'unitLookupMissing',
        unavailable: 'unitLookupUnavailable',
        invalid: 'unitLookupInvalid',
        conflict: 'unitLookupUnavailable',
      } as const;
      this.lookup.set(failures[result.kind]);
    }
  }

  async save() {
    const signal = this.draft?.signal;
    if (!signal || !this.current(signal) || !this.canEdit() || this.saving())
      return;
    const command = this.command();
    this.statusArea().nativeElement.focus();
    if (!command) {
      this.notice.set('unitRolesInvalid');
      return;
    }
    this.saving.set(true);
    this.notice.set('unitRolesSaving');
    const result = await this.api.save(this.articleId(), command, signal);
    if (!this.current(signal)) return;
    this.saving.set(false);
    if (result.kind === 'invalid') {
      this.notice.set('unitRolesRejected');
      return;
    }
    this.closeEditor();
    if (result.kind === 'ready') {
      this.state.set(result);
      this.notice.set('unitRolesSaved');
    } else {
      this.state.set({ kind: 'refresh' });
      if (result.kind === 'unavailable') this.uncertainCommand = command;
      this.notice.set(
        result.kind === 'conflict'
          ? 'unitRolesConflict'
          : result.kind === 'denied'
            ? 'unitRolesWriteDenied'
            : 'unitRolesUncertain',
      );
    }
  }

  decimal(value: string) {
    return this.prefs.locale() === 'de' ? value.replace('.', ',') : value;
  }

  private command(): ReviseArticleUnitRoles | null {
    const form = this.form.getRawValue();
    const roles = this.roles();
    const increment = this.parseDecimal(form.stockIncrement);
    if (!this.hasUnit(form.stockUnit) || increment === null) return null;
    const command: ReviseArticleUnitRoles = {
      expected_revision: roles?.revision ?? 0,
      stock: { unit: form.stockUnit, increment },
    };
    if (form.purchaseMode !== 'stock') {
      const pack = this.pack();
      const revision =
        form.purchaseMode === 'pinned'
          ? roles?.purchase_pack_rule?.revision
          : pack.kind === 'ready'
            ? pack.value.revision
            : undefined;
      const purchaseIncrement = this.parseDecimal(form.purchaseIncrement);
      if (revision === undefined || purchaseIncrement === null) return null;
      command.purchase = {
        pack_rule_revision: revision,
        increment: purchaseIncrement,
      };
    }
    if (form.salesOverride) {
      const salesIncrement = this.parseDecimal(form.salesIncrement);
      const stockPerUnit = this.parseDecimal(form.salesFactor);
      if (
        !this.hasUnit(form.salesUnit) ||
        salesIncrement === null ||
        stockPerUnit === null
      )
        return null;
      command.sales = {
        unit: form.salesUnit,
        increment: salesIncrement,
        stock_per_unit: stockPerUnit,
      };
    }
    return command;
  }

  private parseDecimal(raw: string): string | null {
    const decimal = raw.trim().replace(',', '.');
    const canonical = decimal
      .replace(/(\.[0-9]{0,5}[1-9])0+$/, '$1')
      .replace(/\.0+$/, '');
    return isPositiveUnitDecimal(canonical) ? canonical : null;
  }

  private hasUnit(code: string) {
    return this.unitOptions().some((unit) => unit.code === code);
  }

  private current(signal = this.lifetime.signal) {
    return (
      !signal.aborted &&
      this.inContext() &&
      this.session.credentialStillCurrent()
    );
  }

  private closeEditor() {
    this.draft?.abort();
    this.draft = undefined;
    this.editing.set(false);
  }
}
