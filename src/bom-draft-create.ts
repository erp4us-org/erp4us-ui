import { ActionIcon } from './action-icon';
import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink, type Params } from '@angular/router';
import type { Article } from './article-api';
import { BomArticlePicker } from './bom-article-picker';
import { createDraft } from './bom-authoring-api';
import { bomExplorerRoute, type BomOwner } from './bom-explorer-api';
import { validRevision, type RevisionPin } from './bom-revision-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback } from './ui';

@Component({
  selector: 'erp-bom-draft-create',
  imports: [
    ActionIcon,
    BomArticlePicker,
    Feedback,
    RouterLink,
    ReactiveFormsModule,
  ],
  template: `
    @if (source(); as pin) {
      <p>{{ t()('bomBasedOn') }}: {{ pin.sku }}/{{ pin.revision }}</p>
    } @else {
      <erp-bom-article-picker
        fieldId="draft-output"
        [connect]="connect()"
        [disabled]="busy()"
        (selected)="article.set($event)"
      />
      @if (article(); as output) {
        <p>{{ output.sku }} · {{ output.name }}</p>
      }
    }
    <form class="form-width" (submit)="$event.preventDefault(); save()">
      <label for="new-draft-revision">{{ t()('bomNewDraftRevision') }}</label>
      <input
        id="new-draft-revision"
        [formControl]="revision"
        maxlength="32"
        (input)="attempt.set(null)"
        required
      />
      <div class="actions">
        <button
          type="submit"
          class="primary"
          [disabled]="busy() || !!attempt() || (!source() && !article())"
        >
          <erp-action-icon action="create" />
          {{ t()('bomCreateDraft') }}
        </button>
      </div>
    </form>
    @if (notice(); as message) {
      <erp-feedback [message]="t()(message)" />
    }
    @if (attempt(); as pin) {
      <a [routerLink]="[base, pin.sku, pin.revision]" [queryParams]="scope()"
        >{{ t()('bomReadAgain') }} · {{ pin.sku }}/{{ pin.revision }}</a
      >
    }
  `,
})
export class BomDraftCreate {
  readonly source = input<RevisionPin>();
  readonly connect = input.required<(signal: AbortSignal) => BomOwner>();
  readonly scope = input<Params>();
  private readonly router = inject(Router);
  protected readonly t = inject(Preferences).t;
  protected readonly base = bomExplorerRoute;
  protected readonly article = signal<Article | null>(null);
  protected readonly revision = new FormControl('', { nonNullable: true });
  protected readonly busy = signal(false);
  protected readonly notice = signal<Message | null>(null);
  protected readonly attempt = signal<RevisionPin | null>(null);
  private readonly active = new AbortController();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.active.abort());
  }

  protected async save() {
    if (this.busy() || this.attempt()) return;
    const source = this.source();
    const sku = source?.sku ?? this.article()?.sku;
    const revision = this.revision.value;
    if (!sku || !validRevision(revision)) {
      this.notice.set('bomInvalidNewDraft');
      return;
    }
    const owner = this.connect()(this.active.signal);
    if (!owner.current()) return;
    this.busy.set(true);
    this.notice.set('busy');
    const pin = { sku, revision };
    const result = await createDraft(owner, pin, source?.revision);
    if (!owner.current()) return;
    this.busy.set(false);
    if ('value' in result) {
      await this.router.navigate([this.base, sku, revision], {
        queryParams: this.scope(),
      });
    } else {
      if (result.message === 'bomUnknown' || result.code === 'pin_exists')
        this.attempt.set(pin);
      this.notice.set(
        result.code === 'pin_exists' ? 'bomDuplicate' : result.message,
      );
    }
  }
}
