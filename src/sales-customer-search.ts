import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  type TemplateRef,
  viewChild,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { SearchCenter, type ReferencePicker } from './search-center';
import { ArticleApi } from './article-api';
import { BusinessReferenceChoices } from './business-reference-select';
import type { Message } from './messages';
import {
  listPartners,
  partnerSearchQuery,
  searchPartners,
  type PartnerReference,
  type PartnerRole,
} from './partner-api';
import { Preferences } from './preferences';
import { Feedback } from './ui';

export type PartnerFindStatus = 'refine' | 'none' | 'denied' | 'unavailable';

/** Partners matching the text, from the directory or the older search. */
export async function findPartners(
  headers: Record<string, string>,
  signal: AbortSignal,
  role: PartnerRole,
  text: string,
): Promise<{
  items: PartnerReference[];
  complete: boolean;
  status: PartnerFindStatus | null;
}> {
  const page = await listPartners(
    headers,
    signal,
    { role, sort: 'code', text },
    null,
  );
  const result =
    page.kind === 'unsupported' && !signal.aborted
      ? await searchPartners(headers, signal, role, text)
      : page;
  if (result.kind !== 'ready')
    return {
      items: [],
      complete: true,
      status: result.kind === 'denied' ? 'denied' : 'unavailable',
    };
  const complete =
    'truncated' in result ? !result.truncated : result.next === null;
  return {
    items: result.items,
    complete,
    status: !complete ? 'refine' : result.items.length ? null : 'none',
  };
}

@Component({
  selector: 'erp-sales-customer-search',
  imports: [ActionIcon, BusinessReferenceChoices, Feedback, NgTemplateOutlet],
  template: `
    @if (api.freshCredential() && api.canReadPartners()) {
      <div>
        @if (external()) {
          <ng-container [ngTemplateOutlet]="choices" />
        } @else {
          <button
            type="button"
            [id]="fieldId()"
            aria-haspopup="dialog"
            (click)="open()"
            [disabled]="disabled()"
          >
            <erp-action-icon action="search" />
            {{
              t()(role() === 'supplier' ? 'chooseSupplier' : 'chooseCustomer')
            }}
          </button>
        }
        <ng-template #choices>
          <erp-feedback [message]="message() ? t()(message()!) : ''" />
          <erp-business-reference-choices
            [options]="results()"
            [disabled]="disabled()"
            (selected)="choose($event)"
          />
        </ng-template>
      </div>
    }
  `,
})
export class SalesCustomerSearch {
  readonly fieldId = input.required<string>();
  readonly disabled = input(false);
  // When the central Workspace search supplies the text, no second input is shown.
  readonly external = input(false);
  // Customers by default; Article commercial facts look up suppliers.
  readonly role = input<PartnerRole>('customer');
  readonly selected = output<PartnerReference>();
  protected readonly labels = computed(() =>
    this.role() === 'supplier'
      ? ({
          discovery: 'supplierDiscovery',
          refine: 'supplierRefine',
          none: 'supplierNone',
          denied: 'supplierDenied',
          unavailable: 'unavailable',
        } as const)
      : ({
          discovery: 'salesCustomerDiscovery',
          refine: 'salesCustomerRefine',
          none: 'salesNoCustomers',
          denied: 'salesCustomerDenied',
          unavailable: 'unavailable',
        } as const),
  );
  protected readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  private readonly center = inject(SearchCenter);
  private readonly choices =
    viewChild.required<TemplateRef<unknown>>('choices');
  private picker?: ReferencePicker;
  protected readonly message = signal<Message | null>(null);
  protected readonly results = signal<PartnerReference[]>([]);
  private request?: AbortController;
  private resultScope?: ReturnType<ArticleApi['scopedContext']>;

  constructor() {
    effect((onCleanup) => {
      this.api.scopedContext();
      this.api.freshCredential();
      this.clearResults();
      onCleanup(() => {
        this.request?.abort();
        const picker = this.picker;
        if (picker) untracked(() => this.center.finish(picker));
      });
    });
  }

  protected clearResults() {
    this.request?.abort();
    this.resultScope = undefined;
    this.results.set([]);
    this.message.set(null);
  }

  protected open() {
    this.picker = {
      label: this.labels().discovery,
      results: this.choices(),
      reset: () => this.clearResults(),
      search: (value) => void this.find(value),
    };
    this.center.pick(this.picker);
  }

  async find(query: string) {
    if (
      this.disabled() ||
      !this.api.canReadPartners() ||
      !this.api.credentialStillCurrent()
    )
      return;
    this.clearResults();
    const text = partnerSearchQuery(query);
    if (!text) {
      this.message.set('partnerSearchInvalid');
      return;
    }
    const scope = this.api.scopedContext();
    const request = new AbortController();
    this.request = request;
    this.message.set('busy');
    const found = await findPartners(
      this.api.requestHeaders(),
      request.signal,
      this.role(),
      text,
    );
    if (
      request.signal.aborted ||
      scope !== this.api.scopedContext() ||
      !this.api.credentialStillCurrent()
    )
      return;
    this.resultScope = scope;
    this.results.set(found.items);
    if (this.external() && found.complete && found.items.length === 1) {
      this.choose(found.items[0]);
      return;
    }
    this.message.set(found.status ? this.labels()[found.status] : null);
  }

  protected choose(customer: PartnerReference) {
    if (
      !this.disabled() &&
      this.api.canReadPartners() &&
      this.resultScope === this.api.scopedContext() &&
      this.api.credentialStillCurrent() &&
      this.results().includes(customer)
    ) {
      if (this.picker) this.center.finish(this.picker);
      this.selected.emit(customer);
      this.clearResults();
    }
  }
}
