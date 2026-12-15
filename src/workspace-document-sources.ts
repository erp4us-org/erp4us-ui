import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideExternalLink, LucideFileText } from '@lucide/angular';
import { DocumentsContext } from './documents-context';
import {
  documentGrants,
  documentsRoute,
  readDocumentBytes,
  readDocumentVersion,
} from './documents-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { ArticleApi } from './article-api';
import { Feedback } from './ui';
import type { DocumentCitation } from './workspace-assistant-api';

const pdf = 'application/pdf';

// Document passages an assistant answer cites. Each citation opens its
// snippet and can open the cited file version through a fresh download
// grant. Titles and snippets are untrusted file text: plain text only.
@Component({
  selector: 'erp-workspace-document-sources',
  imports: [Feedback, LucideExternalLink, LucideFileText, RouterLink],
  template: `
    @if (citations().length) {
      <h4>{{ t()('assistantDocuments') }}</h4>
      <ul class="citations">
        @for (citation of citations(); track key(citation); let i = $index) {
          @let id = headingId() + '-' + i;
          <li>
            <button
              type="button"
              class="chip"
              [attr.aria-expanded]="open() === key(citation)"
              [attr.aria-controls]="id"
              (click)="toggle(citation)"
            >
              <svg lucideFileText aria-hidden="true"></svg
              ><bdi>{{ label(citation) }}</bdi>
            </button>
            @if (open() === key(citation)) {
              <div class="passage" [id]="id">
                @if (citation.snippet; as snippet) {
                  <blockquote>
                    <bdi>{{ snippet }}</bdi>
                  </blockquote>
                } @else {
                  <p class="note">{{ t()('assistantDocumentNoSnippet') }}</p>
                }
                <div class="actions">
                  @if (canOpen()) {
                    <button
                      type="button"
                      class="secondary"
                      [disabled]="opening()"
                      (click)="openFile(citation)"
                    >
                      <svg lucideExternalLink aria-hidden="true"></svg
                      >{{ t()('assistantDocumentOpen') }}
                    </button>
                  }
                  <a
                    [routerLink]="[documentsRoute, citation.documentId]"
                    [queryParams]="scopeQuery()"
                    >{{ t()('assistantDocumentDetails') }}</a
                  >
                </div>
                <erp-feedback
                  [tone]="
                    notice() === 'assistantDocumentOpening'
                      ? 'neutral'
                      : 'error'
                  "
                  [message]="notice() ? t()(notice()!) : ''"
                />
              </div>
            }
          </li>
        }
      </ul>
    }
    @if (incomplete()) {
      <p class="note">{{ t()('assistantDocumentsIncomplete') }}</p>
    }
  `,
  styles: `
    .citations {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      max-inline-size: 100%;
      border-radius: var(--radius-pill, 999px);
      text-align: start;
      overflow-wrap: anywhere;
    }
    .chip svg {
      flex: none;
      inline-size: 1em;
      block-size: 1em;
    }
    .passage {
      display: grid;
      gap: var(--space-2);
      margin-block-start: var(--space-2);
      padding-inline-start: var(--space-3);
      border-inline-start: var(--border-width) solid var(--edge);
    }
    blockquote {
      margin: 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
  `,
})
export class WorkspaceDocumentSources {
  readonly citations = input.required<DocumentCitation[]>();
  readonly incomplete = input(false);
  readonly headingId = input.required<string>();
  protected readonly t = inject(Preferences).t;
  private readonly documents = inject(DocumentsContext);
  private readonly api = inject(ArticleApi);
  protected readonly documentsRoute = documentsRoute;
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly canOpen = computed(() =>
    this.documents.can(documentGrants.read, documentGrants.download),
  );
  protected readonly open = signal<string | null>(null);
  protected readonly opening = signal(false);
  protected readonly notice = signal<Message | null>(null);
  private controller: AbortController | null = null;
  // The newest version each cited document appears in.
  private readonly newest = computed(() => {
    const newest = new Map<string, number>();
    for (const { documentId, version } of this.citations())
      newest.set(documentId, Math.max(newest.get(documentId) ?? 0, version));
    return newest;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.controller?.abort());
  }

  protected key(citation: DocumentCitation) {
    return `${citation.documentId}:${citation.version}:${citation.page ?? ''}`;
  }

  // "SM-48 data sheet · p. 2", plus "v2" when a newer version is also cited.
  protected label(citation: DocumentCitation) {
    const t = this.t();
    const parts = [citation.title ?? t('assistantDocumentUntitled')];
    if (citation.page !== null)
      parts.push(
        t('assistantDocumentPage').replace('{page}', `${citation.page}`),
      );
    if (citation.version < (this.newest().get(citation.documentId) ?? 0))
      parts.push(
        t('assistantDocumentVersion').replace(
          '{version}',
          `${citation.version}`,
        ),
      );
    return parts.join(' · ');
  }

  protected toggle(citation: DocumentCitation) {
    const key = this.key(citation);
    this.controller?.abort();
    this.opening.set(false);
    this.notice.set(null);
    this.open.set(this.open() === key ? null : key);
  }

  // Reads the cited version through a fresh, actor-bound download grant and
  // verifies its bytes. A PDF opens at the cited page in the browser's PDF
  // viewer; other formats are saved, never rendered. The grant is used once
  // and kept nowhere.
  protected async openFile(citation: DocumentCitation) {
    if (this.opening() || !this.canOpen()) return;
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    const { signal } = controller;
    const context = this.documents.context();
    this.opening.set(true);
    this.notice.set('assistantDocumentOpening');
    const headers = this.documents.headers();
    const version = await readDocumentVersion(
      citation.documentId,
      citation.version,
      headers,
      signal,
    );
    if (!this.documents.current(context, signal)) return;
    let failure: Message | null = null;
    if (!version.ok) failure = this.failure(version.status);
    else if (version.value.media_type !== pdf) {
      failure = await this.documents.save(version.value, signal);
    } else {
      const bytes = await readDocumentBytes(version.value, headers, signal);
      if (!this.documents.current(context, signal)) return;
      if (!bytes.ok) failure = this.failure(bytes.status);
      else if (new TextDecoder().decode(bytes.value.subarray(0, 5)) !== '%PDF-')
        failure = 'assistantDocumentFailed';
      else {
        const url = URL.createObjectURL(new Blob([bytes.value], { type: pdf }));
        const link = window.document.createElement('a');
        link.href =
          citation.page !== null ? `${url}#page=${citation.page}` : url;
        link.target = '_blank';
        link.rel = 'noopener';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    }
    if (signal.aborted) return;
    this.opening.set(false);
    this.notice.set(failure);
  }

  private failure(status: number): Message {
    return status === 401 || status === 403
      ? 'assistantDocumentDenied'
      : 'assistantDocumentFailed';
  }
}
