import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { ActionIcon } from './action-icon';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import {
  duplicateOf,
  supplierInvoicesRoute,
  uploadSupplierInvoice,
  uploadType,
  type SupplierInvoiceWrite,
} from './supplier-invoice-api';
import { Feedback } from './ui';

/** What a receive attempt (upload or mail attachment) tells the person. */
export type ReceiveNotice = {
  message: Message;
  detail?: string;
  /** The invoice received before, for a duplicate. */
  earlier?: string;
  tone: 'neutral' | 'error';
};

export function receiveNotice(
  result: Exclude<SupplierInvoiceWrite, { kind: 'ok' }>,
): ReceiveNotice {
  const { detail } = result;
  switch (result.kind) {
    case 'conflict': {
      const earlier = duplicateOf(detail);
      return earlier
        ? { message: 'siDuplicate', earlier, tone: 'error' }
        : detail
          ? { message: 'siUploadRefused', detail, tone: 'error' }
          : { message: 'siDuplicate', tone: 'error' };
    }
    case 'invalid':
      return detail
        ? { message: 'siUploadRefused', detail, tone: 'error' }
        : { message: 'siUploadRefusedPlain', tone: 'error' };
    case 'tooLarge':
      return { message: 'siUploadTooLarge', tone: 'error' };
    case 'unsupported':
      return { message: 'siUploadType', tone: 'error' };
    case 'denied':
      return { message: 'siUploadDenied', tone: 'error' };
    case 'missing':
      return { message: 'inboxMissing', tone: 'error' };
    default:
      return { message: 'siUploadUnknown', tone: 'error' };
  }
}

/** The notice of a receive attempt; a duplicate links the earlier invoice. */
@Component({
  selector: 'erp-receive-notice',
  imports: [Feedback, RouterLink],
  template: `
    @let current = notice();
    <erp-feedback [tone]="current?.tone ?? 'neutral'" [message]="text()" />
    @if (current?.earlier; as earlier) {
      <a
        class="text-sm"
        [routerLink]="[route, earlier]"
        [queryParams]="scopeQuery()"
        >{{ t()('siOpenEarlier') }}</a
      >
    }
  `,
})
export class ReceiveNoticeView {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly route = supplierInvoicesRoute;
  readonly notice = input<ReceiveNotice | null>(null);
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly text = computed(() => {
    const notice = this.notice();
    if (!notice) return '';
    return this.t()(notice.message).replace('{detail}', notice.detail ?? '');
  });
}

// Upload an XML e-invoice or a ZUGFeRD/Factur-X PDF. The file goes to
// Procurement unchanged; the checked invoice opens on success.
@Component({
  selector: 'erp-supplier-invoice-upload',
  imports: [ActionIcon, HlmButton, ReceiveNoticeView],
  host: { class: 'flex flex-col items-end gap-1' },
  template: `
    <input
      #file
      type="file"
      class="sr-only"
      tabindex="-1"
      accept=".xml,.pdf,application/xml,text/xml,application/pdf"
      aria-hidden="true"
      (change)="chosen(file)"
    />
    <button hlmBtn type="button" [disabled]="busy()" (click)="file.click()">
      <erp-action-icon action="upload" />
      {{ t()('siUpload') }}
    </button>
    <erp-receive-notice class="max-w-md text-end" [notice]="notice()" />
  `,
})
export class SupplierInvoiceUpload {
  private readonly api = inject(ArticleApi);
  private readonly router = inject(Router);
  protected readonly t = inject(Preferences).t;
  protected readonly busy = signal(false);
  protected readonly notice = signal<ReceiveNotice | null>(null);

  protected async chosen(element: HTMLInputElement) {
    const file = element.files?.[0];
    element.value = '';
    if (!file || this.busy()) return;
    const type = uploadType(file);
    if (!type) {
      this.notice.set({ message: 'siUploadType', tone: 'error' });
      return;
    }
    this.busy.set(true);
    this.notice.set({ message: 'busy', tone: 'neutral' });
    const result = await uploadSupplierInvoice(
      file,
      file.name,
      type,
      this.api.requestHeaders(),
      new AbortController().signal,
    );
    this.busy.set(false);
    if (result.kind === 'ok') {
      this.notice.set(null);
      void this.router.navigate([supplierInvoicesRoute, result.value.id], {
        queryParams: recordScopeQuery(this.api.grant()),
      });
      return;
    }
    this.notice.set(receiveNotice(result));
  }
}
