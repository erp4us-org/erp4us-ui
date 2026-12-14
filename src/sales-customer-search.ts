import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LucideSearch } from '@lucide/angular';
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

@Component({
  selector: 'erp-sales-customer-search',
  imports: [
    BusinessReferenceChoices,
    Feedback,
    ReactiveFormsModule,
    LucideSearch,
  ],
  template: `
    @if (api.freshCredential() && api.canReadPartners()) {
      <div>
        @if (!external()) {
          <div class="filter-bar">
            <div>
              <label [for]="fieldId()">{{ t()(labels().discovery) }}</label>
              <input
                [id]="fieldId()"
                [formControl]="query"
                (input)="clearResults()"
                (keydown.enter)="submit($event)"
              />
            </div>
            <button type="button" (click)="search()" [disabled]="disabled()">
              <svg lucideSearch aria-hidden="true"></svg>
              {{ t()(labels().find) }}
            </button>
          </div>
        }
        <erp-feedback [message]="message() ? t()(message()!) : ''" />
        <erp-business-reference-choices
          [options]="results()"
          [disabled]="disabled()"
          (selected)="choose($event)"
        />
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
          find: 'supplierFind',
          refine: 'supplierRefine',
          none: 'supplierNone',
          denied: 'supplierDenied',
        } as const)
      : ({
          discovery: 'salesCustomerDiscovery',
          find: 'salesFindCustomer',
          refine: 'salesCustomerRefine',
          none: 'salesNoCustomers',
          denied: 'salesCustomerDenied',
        } as const),
  );
  protected readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly query = new FormControl('', { nonNullable: true });
  protected readonly message = signal<Message | null>(null);
  protected readonly results = signal<PartnerReference[]>([]);
  private request?: AbortController;
  private resultScope?: ReturnType<ArticleApi['scopedContext']>;

  constructor() {
    effect((onCleanup) => {
      this.api.scopedContext();
      this.api.freshCredential();
      this.query.reset();
      this.clearResults();
      onCleanup(() => this.request?.abort());
    });
  }

  protected clearResults() {
    this.request?.abort();
    this.resultScope = undefined;
    this.results.set([]);
    this.message.set(null);
  }

  protected submit(event: Event) {
    event.preventDefault();
    void this.search();
  }

  find(text: string) {
    this.query.setValue(text);
    void this.search();
  }

  protected async search() {
    if (
      this.disabled() ||
      !this.api.canReadPartners() ||
      !this.api.credentialStillCurrent()
    )
      return;
    this.clearResults();
    const text = partnerSearchQuery(this.query.value);
    if (!text) {
      this.message.set('partnerSearchInvalid');
      return;
    }
    const scope = this.api.scopedContext();
    const request = new AbortController();
    this.request = request;
    this.message.set('busy');
    const headers = this.api.requestHeaders();
    const page = await listPartners(
      headers,
      request.signal,
      { role: this.role(), sort: 'code', text },
      null,
    );
    const result =
      page.kind === 'unsupported' && !request.signal.aborted
        ? await searchPartners(headers, request.signal, this.role(), text)
        : page;
    if (
      request.signal.aborted ||
      scope !== this.api.scopedContext() ||
      !this.api.credentialStillCurrent()
    )
      return;
    if (result.kind === 'ready') {
      this.resultScope = scope;
      this.results.set(result.items);
      const complete =
        'truncated' in result ? !result.truncated : result.next === null;
      if (this.external() && complete && result.items.length === 1) {
        this.choose(result.items[0]);
        return;
      }
      this.message.set(
        ('truncated' in result ? result.truncated : result.next !== null)
          ? this.labels().refine
          : result.items.length
            ? null
            : this.labels().none,
      );
    } else {
      this.message.set(
        result.kind === 'denied' ? this.labels().denied : 'unavailable',
      );
    }
  }

  protected choose(customer: PartnerReference) {
    if (
      !this.disabled() &&
      this.api.canReadPartners() &&
      this.resultScope === this.api.scopedContext() &&
      this.api.credentialStillCurrent() &&
      this.results().includes(customer)
    ) {
      this.selected.emit(customer);
      this.clearResults();
    }
  }
}
