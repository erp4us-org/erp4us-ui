import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LucideFileSearch } from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  evidenceMediaTypes,
  readPurchaseOrderEvidence,
  type DocumentVersion,
  type EvidenceStatus,
  type PurchaseOrderEvidence,
} from './documents-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback } from './ui';

const statuses = {
  text_available: 'documentsEvidenceText',
  ambiguous_plain_text: 'documentsEvidenceAmbiguous',
  ambiguous_text: 'documentsEvidenceAmbiguous',
  malformed_mail: 'documentsEvidenceMalformed',
  malformed_pdf: 'documentsEvidenceMalformed',
  mail_too_large: 'documentsEvidenceTooLarge',
  pdf_limit_exceeded: 'documentsEvidenceTooLarge',
  text_too_large: 'documentsEvidenceTextTooLarge',
  unsupported_msg: 'documentsEvidenceOutlook',
  unsupported_media_type: 'documentsEvidenceUnsupported',
  unsupported_pdf: 'documentsEvidenceUnsupported',
  no_plain_text: 'documentsEvidenceNoText',
  scan_or_no_text: 'documentsEvidenceScan',
  unsupported_encoding: 'documentsEvidenceEncoding',
  binary_text: 'documentsEvidenceBinary',
  encrypted_pdf: 'documentsEvidenceEncrypted',
} as const satisfies Record<EvidenceStatus, Message>;

type State =
  | { kind: 'busy' }
  | { kind: 'ready'; evidence: PurchaseOrderEvidence }
  | { kind: 'failed'; message: Message };

// Reads untrusted supplier text from one mail or PDF version for manual
// review against a linked purchase order. Never changes the order.
@Component({
  selector: 'erp-document-evidence',
  imports: [Feedback, LucideFileSearch, ReactiveFormsModule],
  template: `
    @if (kind()) {
      <div class="evidence">
        @if (purchaseOrders().length > 1) {
          <label [for]="fieldId()">{{ t()('documentsEvidenceOrder') }}</label>
          <select [id]="fieldId()" [formControl]="order">
            @for (id of purchaseOrders(); track id) {
              <option [value]="id">{{ id }}</option>
            }
          </select>
        }
        <button
          type="button"
          [disabled]="state()?.kind === 'busy'"
          [attr.aria-label]="t()('documentsEvidenceRead') + ' · ' + label()"
          (click)="read()"
        >
          <svg lucideFileSearch aria-hidden="true"></svg
          >{{ t()('documentsEvidenceRead') }}
        </button>
        @switch (state()?.kind) {
          @case ('busy') {
            <erp-feedback [message]="t()('documentsEvidenceLoading')" />
          }
          @case ('failed') {
            <erp-feedback tone="error" [message]="t()(failure())" />
          }
        }
        @if (evidence(); as found) {
          <p role="status">
            {{ t()(statuses[found.status]) }}
            @if (found.location !== null) {
              ·
              {{
                t()(
                  found.kind === 'mail'
                    ? 'documentsEvidencePart'
                    : 'documentsEvidencePage'
                )
              }}
              {{ found.location }}
            }
          </p>
          @if (found.text !== null) {
            <p>{{ t()('documentsEvidenceUntrusted') }}</p>
            <pre class="supplier-text">{{ found.text }}</pre>
          }
        }
      </div>
    }
  `,
  styles: `
    .evidence {
      display: grid;
      gap: var(--space-2);
      justify-items: start;
      margin-block-start: var(--space-2);
    }
    .supplier-text {
      max-inline-size: 100%;
      margin: 0;
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--edge);
      border-radius: var(--radius-sm);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      font: inherit;
    }
  `,
})
export class DocumentEvidence {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly statuses = statuses;
  readonly version = input.required<DocumentVersion>();
  /** IDs of purchase orders linked to this document. */
  readonly purchaseOrders = input.required<string[]>();
  readonly label = input.required<string>();
  protected readonly order = new FormControl('', { nonNullable: true });
  protected readonly kind = computed(() => {
    const mediaType = this.version().media_type as string;
    return this.purchaseOrders().length &&
      this.api.grant()?.permissions.includes('procurement.purchase-order.read')
      ? (Object.entries(evidenceMediaTypes).find(
          ([type]) => type === mediaType,
        )?.[1] ?? null)
      : null;
  });
  protected readonly fieldId = computed(
    () =>
      `document-evidence-${this.version().document_id}-${this.version().version}`,
  );
  protected readonly state = signal<State | null>(null);
  protected readonly evidence = computed(() => {
    const state = this.state();
    return state?.kind === 'ready' ? state.evidence : null;
  });
  protected readonly failure = computed(() => {
    const state = this.state();
    return state?.kind === 'failed' ? state.message : 'documentsEvidenceFailed';
  });
  private lifetime = new AbortController();

  constructor() {
    effect(() => {
      const orders = this.purchaseOrders();
      this.version();
      this.api.scopedContext();
      untracked(() => {
        this.lifetime.abort();
        this.lifetime = new AbortController();
        this.state.set(null);
        this.order.setValue(orders[0] ?? '');
      });
    });
    this.order.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.state.set(null));
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected async read() {
    const kind = this.kind();
    const order = this.order.value;
    if (!kind || !this.purchaseOrders().includes(order)) return;
    const signal = this.lifetime.signal;
    this.state.set({ kind: 'busy' });
    const result = await readPurchaseOrderEvidence(
      kind,
      this.version(),
      order,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    if (result.ok) this.state.set({ kind: 'ready', evidence: result.value });
    else
      this.state.set({
        kind: 'failed',
        message:
          result.status === 401 || result.status === 403
            ? 'documentsEvidenceDenied'
            : result.status === 404
              ? 'documentsEvidenceMissing'
              : result.status === 0
                ? 'documentsEvidenceUnverified'
                : 'documentsEvidenceFailed',
      });
  }
}
