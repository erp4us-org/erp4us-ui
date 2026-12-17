import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormRecord, ReactiveFormsModule } from '@angular/forms';
import { ArticleApi, isArticleId } from './article-api';
import { BudgetApprovalPanel } from './budget-approval';
import { BrowserIdentity } from './browser-identity';
import type { Message } from './messages';
import { PlannedQuotePanel } from './planned-quote';
import { Preferences } from './preferences';
import {
  readVerifiedTerms,
  shortageKey,
  unitPrice,
  type PurchaseDraft,
  type Shortage,
  type Supplier,
  type Terms,
} from './procurement-terms-api';
import { calendarDate } from './supplier-confirmation-api';
import { RecordList, RecordCell } from './record-list';
import { Feedback } from './ui';

interface Edit {
  supplier_id: string;
  unit_price: string;
}
interface PendingSave {
  body: string;
  revision: number;
  acknowledged: boolean;
}
interface Access {
  draft: PurchaseDraft;
  headers: Record<string, string>;
  signal: AbortSignal;
  canEdit: boolean;
  context: ReturnType<ArticleApi['scopedContext']>;
  refresh: number;
}
const empty = { supplier_id: '', unit_price: '' };

@Component({
  selector: 'erp-procurement-terms',
  imports: [
    ActionIcon,
    Feedback,
    BudgetApprovalPanel,
    PlannedQuotePanel,
    ReactiveFormsModule,
    RecordList,
    RecordCell,
  ],
  template: ` <section class="terms">
    @let blocksApproval = quoteBlocksApproval();
    @let blocksEdits = quoteBlocksEdits();
    <h4 id="draft-purchase-terms">{{ t()('purchaseTerms') }}</h4>
    <p>{{ t()('purchaseTermsIntro') }}</p>
    <erp-feedback [message]="message() ? t()(message()!) : ''" />
    @if (selectedRevision(); as revision) {
      <erp-feedback [message]="t()('plannedQuoteSaved') + ' ' + revision" />
    }
    @if (stored(); as terms) {
      <p>
        {{ t()('purchaseTermsRevision') }}: {{ terms.revision }} ·
        {{ t()('purchaseTermsTotal') }}: {{ terms.currency }} {{ terms.total }}
      </p>

      <erp-record-list
        [caption]="t()('savedPurchaseTerms')"
        [hideCaption]="true"
        [rows]="terms.lines"
      >
        <ng-template
          [erpCellOf]="terms.lines"
          [sortValue]="(line) => line.sku"
          erpCell="sku"
          [label]="t()('sku')"
          let-line
        >
          {{ label(line) }}
        </ng-template>
        <ng-template
          [erpCellOf]="terms.lines"
          [sortValue]="(line) => line.supplier.name"
          erpCell="supplier"
          [label]="t()('supplier')"
          let-line
        >
          {{ line.supplier.code }} · {{ line.supplier.name }}
        </ng-template>
        <ng-template
          [erpCellOf]="terms.lines"
          [sortValue]="(line) => +line.unit_price"
          erpCell="purchaseTermsUnitPrice"
          [label]="t()('purchaseTermsUnitPrice')"
          let-line
          numeric
        >
          EUR {{ line.unit_price }}
        </ng-template>
        <ng-template
          [erpCellOf]="terms.lines"
          [sortValue]="(line) => +line.line_total"
          erpCell="purchaseTermsLineTotal"
          [label]="t()('purchaseTermsLineTotal')"
          let-line
          numeric
        >
          EUR {{ line.line_total }}
        </ng-template>
        <ng-template
          [erpCellOf]="terms.lines"
          [sortValue]="(line) => line.requested_delivery?.date"
          erpCell="purchaseTermsRequestedDate"
          [label]="t()('purchaseTermsRequestedDate')"
          let-line
        >
          @if (line.requested_delivery; as request) {
            <time [attr.datetime]="request.date">{{
              displayDate(request.date)
            }}</time>
            <div>
              {{ t()('purchaseTermsDateActor') }}:
              {{ recordedBy(request.actor_id) }}
            </div>
            <div>
              {{ t()('purchaseTermsDateSourceRevision') }}:
              {{ request.terms_revision }}
            </div>
          } @else {
            {{ t()('purchaseTermsDateNotRecorded') }}
          }
        </ng-template>
      </erp-record-list>
    }
    @if (quoteFeature()) {
      <erp-planned-quote
        [draft]="draft()"
        [termsRevision]="stored()?.revision ?? null"
        [suppliers]="suppliers()"
        [locked]="locked() || busy() || !!pending() || approvalBusy()"
        [dirty]="dirty()"
        (reloadTerms)="refreshAfterSelection($event)"
      />
    }
    @if (stored(); as terms) {
      @if (!blocksApproval) {
        <erp-budget-approval
          [planId]="terms.plan_id"
          [proposalId]="terms.proposal_id"
          [termsRevision]="terms.revision"
          [locked]="locked() || busy() || !!pending() || dateChanged()"
        />
      }
    }
    @if (api.canEditProposalTerms() && loaded() && !locked()) {
      <form #termsForm (submit)="$event.preventDefault()">
        <fieldset [disabled]="busy() || !!pending() || blocksEdits">
          <legend id="edit-draft-purchase-terms">
            {{ t()('editPurchaseTerms') }}
          </legend>
          <p id="planned-purchase-price-hint">
            {{ t()('plannedPurchasePriceHint') }}
          </p>
          @if (stored()) {
            <p id="requested-date-hint">{{ t()('purchaseTermsDateHint') }}</p>
          }

          <erp-record-list
            [caption]="t()('editPurchaseTerms')"
            [hideCaption]="true"
            [rows]="draft().lines"
          >
            <ng-template
              [erpCellOf]="draft().lines"
              [sortValue]="(line) => line.sku"
              erpCell="sku"
              [label]="t()('sku')"
              let-line
            >
              {{ label(line) }}
            </ng-template>
            <ng-template
              [erpCellOf]="draft().lines"
              [sortValue]="(line) => +line.pieces"
              erpCell="materialToBuy"
              [label]="t()('materialToBuy')"
              let-line
              numeric
            >
              {{ line.pieces }} {{ line.unit }}
            </ng-template>
            <ng-template
              [erpCellOf]="draft().lines"
              erpCell="supplier"
              [sortValue]="(line) => supplierName(line)"
              [label]="t()('supplier')"
              let-line
            >
              <select
                required
                #supplier
                [value]="edit(line).supplier_id"
                [attr.aria-label]="t()('supplier') + ' ' + label(line)"
                (change)="change(line, { supplier_id: supplier.value })"
              >
                <option value="">
                  {{ t()('selectPurchaseSupplier') }}
                </option>
                @for (option of suppliers(); track option.id) {
                  <option
                    [value]="option.id"
                    [selected]="option.id === edit(line).supplier_id"
                  >
                    {{ option.code }} · {{ option.name }}
                  </option>
                }
              </select>
            </ng-template>
            <ng-template
              [erpCellOf]="draft().lines"
              erpCell="purchaseTermsUnitPrice"
              [sortValue]="(line) => editedPrice(line)"
              [label]="t()('purchaseTermsUnitPrice')"
              let-line
            >
              <input
                type="text"
                inputmode="decimal"
                maxlength="10"
                required
                placeholder="0.00"
                #price
                [attr.aria-label]="
                  t()('purchaseTermsUnitPrice') + ' ' + label(line)
                "
                aria-describedby="planned-purchase-price-hint"
                [value]="edit(line).unit_price"
                (input)="change(line, { unit_price: price.value })"
              />
            </ng-template>
            @if (stored()) {
              <ng-template
                [erpCellOf]="draft().lines"
                erpCell="purchaseTermsProposedDate"
                [sortValue]="(line) => dateForm.controls[key(line)]?.value"
                [label]="t()('purchaseTermsProposedDate')"
                let-line
              >
                @if (dateForm.controls[key(line)]; as date) {
                  <input
                    type="date"
                    min="0001-01-01"
                    max="9999-12-31"
                    [formControl]="date"
                    [attr.aria-label]="
                      t()('purchaseTermsProposedDate') + ' ' + label(line)
                    "
                    aria-describedby="requested-date-hint"
                  />
                }
              </ng-template>
            }
          </erp-record-list>
          @if (next(); as cursor) {
            <button
              type="button"
              (click)="more(cursor)"
              [disabled]="loadingSuppliers()"
            >
              <erp-action-icon action="next" />
              {{ t()('morePurchaseSuppliers') }}
            </button>
          }
          <button
            type="button"
            (click)="save(termsForm)"
            [disabled]="!complete() || !dirty()"
          >
            <erp-action-icon action="save" />
            {{ t()('savePurchaseTerms') }}
          </button>
        </fieldset>
      </form>
    }
    @if (pending(); as save) {
      @if (!busy() && !locked()) {
        <button type="button" (click)="retry()">
          <erp-action-icon action="save" />
          {{
            t()(
              save.acknowledged
                ? 'purchaseTermsVerifySave'
                : 'purchaseTermsRetrySave'
            )
          }}
        </button>
      }
    } @else if (
      message() === 'purchaseTermsConflict' ||
      message() === 'purchaseTermsUnavailable' ||
      message() === 'purchaseTermsDenied' ||
      message() === 'unavailable'
    ) {
      <button
        type="button"
        (click)="reload.update((n) => n + 1)"
        [disabled]="busy() || blocksEdits"
      >
        <erp-action-icon action="retry" />
        {{ t()('reloadPurchaseTerms') }}
      </button>
    }
  </section>`,
  styles: [
    `
      .terms input {
        width: 9em;
      }
      .terms fieldset {
        min-inline-size: 0;
      }
    `,
  ],
})
export class ProcurementTermsPanel {
  readonly draft = input.required<PurchaseDraft>();
  readonly locked = input(false);
  readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;

  // Procurement records only the actor ID; the session names only the
  // current actor.
  recordedBy(id: string) {
    return id.toLowerCase() === this.api.actorId()?.toLowerCase()
      ? this.t()('recordedByYou')
      : this.t()('recordedByOther');
  }
  private readonly dateFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'long',
        timeZone: 'UTC',
      }),
  );
  readonly key = shortageKey;
  readonly stored = signal<Terms | null>(null);
  readonly loaded = signal(false);
  readonly edits = signal<Record<string, Edit>>({});
  readonly dateForm = new FormRecord<FormControl<string>>({});
  private readonly dates = toSignal(this.dateForm.valueChanges, {
    initialValue: this.dateForm.value,
  });
  readonly suppliers = signal<Supplier[]>([]);
  readonly next = signal<string | null>(null);
  readonly message = signal<Message | null>(null);
  readonly busy = signal(false);
  readonly loadingSuppliers = signal(false);
  readonly reload = signal(0);
  private readonly budget = viewChild(BudgetApprovalPanel);
  private readonly quotes = viewChild(PlannedQuotePanel);
  readonly approvalBusy = computed(() => this.budget()?.busy() ?? false);
  readonly quoteFeature = computed(
    () => this.identity.available()?.plannedQuoteSelection ?? false,
  );
  readonly quoteBlocksApproval = computed(
    () => this.quoteFeature() && (this.quotes()?.blocksApproval() ?? true),
  );
  readonly quoteBlocksEdits = computed(
    () => this.quotes()?.blocksEdits() ?? false,
  );
  readonly selectedRevision = linkedSignal({
    source: () => [
      this.draft(),
      this.api.scopedContext(),
      this.api.freshCredential(),
    ],
    computation: (): number | null => null,
  });
  readonly approved = computed(() => {
    const saved = this.stored(),
      approval = this.budget()?.approved();
    return saved &&
      approval &&
      this.isCurrent(this.access) &&
      !this.busy() &&
      !this.pending() &&
      !this.quoteBlocksApproval() &&
      !this.dateChanged() &&
      approval.plan_id === saved.plan_id &&
      approval.proposal_id === saved.proposal_id &&
      approval.terms_revision === saved.revision &&
      approval.currency === saved.currency &&
      approval.total === saved.total
      ? approval
      : null;
  });
  readonly complete = computed(
    () =>
      Object.values(this.dates()).every(
        (date) => !date || calendarDate(date),
      ) &&
      this.draft().lines.every((line) => {
        const edit = this.edit(line);
        return (
          unitPrice.test(edit.unit_price) &&
          this.suppliers().some((supplier) => supplier.id === edit.supplier_id)
        );
      }),
  );
  private readonly dateChanges = computed(
    () =>
      new Map(
        this.stored()?.lines.map((line) => {
          const key = this.key(line);
          const date = this.dates()[key];
          return [
            key,
            date === line.requested_delivery?.date ? undefined : date,
          ] as const;
        }),
      ),
  );
  readonly dateChanged = computed(() =>
    [...this.dateChanges().values()].some(Boolean),
  );
  readonly dirty = computed(() => {
    const saved = this.stored();
    return (
      !saved ||
      this.dateChanged() ||
      saved.lines.some((line) => {
        const edit = this.edit(line);
        return (
          edit.supplier_id !== line.supplier.id ||
          edit.unit_price !== line.unit_price
        );
      })
    );
  });
  private access?: Access;
  readonly pending = signal<PendingSave | null>(null);

  constructor() {
    effect((onCleanup) => {
      const refresh = this.reload(),
        context = this.api.scopedContext();
      const draft = this.draft();
      const headers = this.api.requestHeaders();
      const canEdit = this.api.canEditProposalTerms();
      this.access = undefined;
      this.pending.set(null);
      this.setStored(null);
      this.loaded.set(false);
      this.suppliers.set([]);
      this.next.set(null);
      this.message.set(null);
      this.busy.set(false);
      this.loadingSuppliers.set(false);
      if (!this.api.canReadProposal() || !isArticleId(draft.plan_id)) return;
      if (!this.api.freshCredential()) {
        this.message.set('purchaseTermsDenied');
        return;
      }
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      this.access = {
        draft,
        headers,
        signal: controller.signal,
        canEdit,
        context,
        refresh,
      };
      void this.load(this.access);
    });
  }

  label(line: Shortage) {
    return line.revision ? `${line.sku} · ${line.revision}` : line.sku;
  }
  displayDate(date: string) {
    return this.dateFormat().format(Date.parse(date));
  }
  refreshAfterSelection(revision: number | null) {
    this.selectedRevision.set(revision);
    this.reload.update((n) => n + 1);
  }
  edit(line: Shortage) {
    return this.edits()[this.key(line)] ?? empty;
  }

  protected supplierName(line: Shortage) {
    const id = this.edit(line).supplier_id;
    return this.suppliers().find((supplier) => supplier.id === id)?.name;
  }

  protected editedPrice(line: Shortage) {
    // Keep the focused line in place while the operator types.
    const price = untracked(() => this.edit(line).unit_price);
    return unitPrice.test(price) ? Number(price) : null;
  }
  change(line: Shortage, update: Partial<Edit>) {
    this.edits.update((edits) => ({
      ...edits,
      [this.key(line)]: { ...this.edit(line), ...update },
    }));
  }

  more(cursor: string) {
    if (
      this.isCurrent(this.access) &&
      !this.locked() &&
      !this.loadingSuppliers() &&
      cursor === this.next()
    ) {
      void this.loadSuppliers(this.access, cursor);
    }
  }

  save(form: HTMLFormElement) {
    const access = this.access;
    if (
      !this.isCurrent(access) ||
      !access.canEdit ||
      this.locked() ||
      !this.loaded() ||
      this.busy() ||
      this.pending() ||
      this.quoteBlocksEdits() ||
      !this.complete() ||
      !this.dirty() ||
      !form.reportValidity()
    )
      return;
    const stored = this.stored();
    const expectedRevision = stored?.revision ?? 0;
    const lines = (stored?.lines ?? access.draft.lines).map((line) => {
      const date = this.dateChanges().get(this.key(line));
      return {
        sku: line.sku,
        revision: line.revision,
        ...this.edit(line),
        ...(date ? { requested_delivery_date: date } : {}),
      };
    });
    const pending = {
      body: JSON.stringify({
        command_id: crypto.randomUUID(),
        expected_revision: expectedRevision,
        lines,
      }),
      revision: expectedRevision + 1,
      acknowledged: false,
    };
    this.pending.set(pending);
    void this.finishSave(access, pending);
  }

  retry() {
    const access = this.access;
    const pending = this.pending();
    if (
      pending &&
      this.isCurrent(access) &&
      access.canEdit &&
      !this.locked() &&
      !this.busy()
    )
      void this.finishSave(access, pending);
  }

  private async finishSave(access: Access, pending: PendingSave) {
    const { draft } = access;
    this.busy.set(true);
    this.message.set('busy');
    try {
      if (!pending.acknowledged) {
        const response = await this.request(
          access,
          this.path(draft.plan_id, 'v1'),
          pending.body,
        );
        if (!this.isCurrent(access)) return;
        if (this.stopForStatus(response.status)) return;
        if (response.status === 400) {
          this.pending.set(null);
          this.message.set('purchaseTermsInvalid');
          return;
        }
        if (response.status !== 200 && response.status !== 201)
          throw new Error('Terms save outcome unknown');
        pending = { ...pending, acknowledged: true };
        this.pending.set(pending);
      }
      // The v1 acknowledgement cannot establish requested dates or their source.
      const response = await this.request(
        access,
        `${this.path(draft.plan_id, 'v2')}?expected_revision=${pending.revision}`,
      );
      if (!this.isCurrent(access) || this.stopForStatus(response.status))
        return;
      const terms = await readVerifiedTerms(response, draft, pending.revision);
      if (!this.isCurrent(access)) return;
      this.setStored(terms);
      this.pending.set(null);
      this.message.set('purchaseTermsSaved');
    } catch {
      if (this.isCurrent(access))
        this.message.set(
          pending.acknowledged
            ? 'purchaseTermsSavedUnverified'
            : 'purchaseTermsOutcomeUnknown',
        );
    } finally {
      if (this.isCurrent(access)) this.busy.set(false);
    }
  }

  private stopForStatus(status: number) {
    const denied = status === 401 || status === 403;
    if (!denied && status !== 409) return false;
    this.pending.set(null);
    this.setStored(null);
    this.loaded.set(false);
    this.message.set(denied ? 'purchaseTermsDenied' : 'purchaseTermsConflict');
    return true;
  }

  private isCurrent(access?: Access): access is Access {
    return (
      !!access &&
      !access.signal.aborted &&
      this.api.credentialStillCurrent() &&
      access.context === this.api.scopedContext() &&
      access.refresh === this.reload() &&
      access.draft === this.draft()
    );
  }

  private path(plan: string, version: 'v1' | 'v2') {
    return `/${version}/procurement/proposals/by-plan/${plan}/terms`;
  }
  private request(access: Access, path: string, body?: string) {
    return fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
      body,
      headers: {
        ...access.headers,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      signal: AbortSignal.any([
        access.signal,
        AbortSignal.timeout(body === undefined ? 6000 : 10000),
      ]),
      cache: 'no-store',
      redirect: 'error',
    });
  }

  private setStored(terms: Terms | null) {
    for (const key of Object.keys(this.dateForm.controls))
      this.dateForm.removeControl(key);
    for (const line of terms?.lines ?? [])
      this.dateForm.addControl(
        this.key(line),
        new FormControl('', { nonNullable: true }),
      );
    this.stored.set(terms);
    this.edits.set(
      Object.fromEntries(
        (terms?.lines ?? []).map((line) => [
          this.key(line),
          { supplier_id: line.supplier.id, unit_price: line.unit_price },
        ]),
      ),
    );
    if (terms) this.mergeSuppliers(terms.lines.map((line) => line.supplier));
  }

  private async load(access: Access) {
    try {
      const response = await this.request(
        access,
        this.path(access.draft.plan_id, 'v2'),
      );
      if (!this.isCurrent(access) || this.stopForStatus(response.status))
        return;
      if (response.status === 404) {
        // A missing v2 route can also return 404. Permit initial supplier/price
        // entry only when the legacy owner read also reports no saved terms.
        const legacy = await this.request(
          access,
          this.path(access.draft.plan_id, 'v1'),
        );
        if (!this.isCurrent(access) || this.stopForStatus(legacy.status))
          return;
        if (legacy.status !== 404)
          throw new Error('Verified terms unavailable');
      } else {
        const stored = await readVerifiedTerms(response, access.draft);
        if (!this.isCurrent(access)) return;
        this.setStored(stored);
      }
      this.loaded.set(true);
      if (access.canEdit) await this.loadSuppliers(access);
    } catch {
      if (this.isCurrent(access)) this.message.set('purchaseTermsUnavailable');
    }
  }

  private mergeSuppliers(suppliers: Supplier[]) {
    this.suppliers.update((previous) => [
      ...new Map(
        [...previous, ...suppliers].map((supplier) => [supplier.id, supplier]),
      ).values(),
    ]);
  }

  private async loadSuppliers(access: Access, cursor?: string) {
    this.loadingSuppliers.set(true);
    try {
      const parameters = new URLSearchParams({ role: 'supplier' });
      if (cursor) parameters.set('after', cursor);
      const response = await this.request(access, `/v1/partners?${parameters}`);
      if (!response.ok) throw new Error('Suppliers unavailable');
      const page: { items: Supplier[]; next_after: string | null } =
        await response.json();
      if (!this.isCurrent(access)) return;
      this.mergeSuppliers(page.items);
      this.next.set(page.next_after);
    } catch {
      if (this.isCurrent(access) && !this.message())
        this.message.set('unavailable');
    } finally {
      if (this.isCurrent(access)) this.loadingSuppliers.set(false);
    }
  }
}
