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
import { ArticleApi } from './article-api';
import { listMail, mailGrants, type Mail } from './mail-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback } from './ui';
import { Values } from './values';

// The latest received and sent mail with a partner's contact address
// (erp4us#727), read with the reader's own rights. Mail content is the
// sender's data: only subject, addresses and state are shown.
@Component({
  selector: 'erp-partner-mail',
  imports: [Feedback],
  template: `
    @if (allowed()) {
      <section class="card" aria-labelledby="partner-mail-heading">
        <h2 id="partner-mail-heading">{{ t()('mailWithPartner') }}</h2>
        @if (items(); as list) {
          @if (!list.length) {
            <p>{{ t()('mailNone') }}</p>
          } @else {
            <ul>
              @for (mail of list; track mail.id) {
                <li>
                  {{ format().instant(mail.sentAt ?? mail.createdAt) }} ·
                  {{ t()(stateLabel[mail.state]) }} ·
                  <bdi>{{ mail.subject }}</bdi>
                </li>
              }
            </ul>
          }
        } @else if (message(); as notice) {
          <erp-feedback
            [tone]="notice === 'busy' ? 'neutral' : 'error'"
            [message]="t()(notice)"
          />
        }
      </section>
    }
  `,
  styles: `
    ul {
      margin: 0;
      padding-inline-start: var(--space-4);
      overflow-wrap: anywhere;
    }
  `,
})
export class PartnerMail {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly format = inject(Values).format;
  /** The mail address found in the partner's contact. */
  readonly address = input.required<string>();
  protected readonly stateLabel = {
    received: 'mailReceived',
    skipped: 'mailSkipped',
    sending: 'mailSending',
    sent: 'mailSent',
    failed: 'mailFailed',
  } as const satisfies Record<Mail['state'], Message>;
  protected readonly allowed = computed(
    () => this.api.grant()?.permissions.includes(mailGrants.read) ?? false,
  );
  protected readonly items = signal<Mail[] | null>(null);
  protected readonly message = signal<Message | null>(null);
  private lifetime = new AbortController();

  constructor() {
    effect(() => {
      const address = this.address();
      const allowed = this.allowed();
      this.api.scopedContext();
      untracked(() => {
        if (allowed) void this.load(address);
      });
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  private async load(address: string) {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    const signal = this.lifetime.signal;
    this.items.set(null);
    this.message.set('busy');
    const result = await listMail(
      { address },
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    if (result.kind === 'ok') this.items.set(result.value);
    else this.message.set('mailListUnavailable');
  }
}
