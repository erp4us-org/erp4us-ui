import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { ArticleApi } from './article-api';
import {
  mailGrants,
  readMailbox,
  testMailbox,
  type MailboxTest,
  type MailEndpoint,
  type Mailbox,
} from './mail-api';
import { MailSetup } from './mail-setup';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback, PageHeading, Section, StatusLabel } from './ui';
import { Values } from './values';

// Administration → Mail (erp4us#727): the company mailbox, the last inbox
// check and an explicit connection test. With documents.mail.configure an
// administrator sets the mailbox below (MailSetup); passwords never return.
@Component({
  imports: [
    ActionIcon,
    HlmButtonImports,
    Feedback,
    MailSetup,
    PageHeading,
    Section,
    StatusLabel,
  ],
  template: `
    <erp-page-heading
      [title]="t()('mailSettings')"
      [description]="t()('mailSettingsIntro')"
    />
    @if (readMessage(); as notice) {
      <erp-feedback
        [tone]="notice === 'busy' ? 'neutral' : 'error'"
        [message]="t()(notice)"
      />
      @if (notice === 'mailUnavailable') {
        <button hlmBtn variant="outline" type="button" (click)="load()">
          <erp-action-icon action="retry" />
          {{ t()('mailRetry') }}
        </button>
      }
    }
    @if (mailbox(); as box) {
      <erp-section [title]="t()('mailboxStatus')">
        @if (!box.configured) {
          <p class="m-0">{{ t()('mailboxNotConfigured') }}</p>
        } @else {
          @if (!canConfigure() || test()) {
            <div class="endpoints">
              @for (part of parts; track part.key) {
                <section [attr.aria-labelledby]="'mail-' + part.key">
                  <h3
                    class="m-0 text-sm font-semibold"
                    [id]="'mail-' + part.key"
                  >
                    {{ t()(part.label) }}
                    @if (test(); as result) {
                      <erp-status-label
                        [tone]="result[part.key].ok ? 'success' : 'error'"
                        >{{
                          t()(
                            result[part.key].ok
                              ? 'mailTestOk'
                              : 'mailTestFailed'
                          )
                        }}</erp-status-label
                      >
                    }
                  </h3>
                  @if (test()?.[part.key]?.error; as error) {
                    <p class="m-0 text-sm" role="status">{{ error }}</p>
                  }
                  @if (canConfigure()) {
                    <!-- The settings below show the values. -->
                  } @else if (box[part.key]; as endpoint) {
                    <dl class="entity-details">
                      <dt>{{ t()('mailServer') }}</dt>
                      <dd>
                        <bdi>{{ endpoint.host }}:{{ endpoint.port }}</bdi>
                      </dd>
                      <dt>{{ t()('mailSecurity') }}</dt>
                      <dd>{{ t()(security(endpoint)) }}</dd>
                      <dt>{{ t()('mailUser') }}</dt>
                      <dd>
                        <bdi>{{ endpoint.user }}</bdi>
                      </dd>
                      @if (part.key === 'imap') {
                        <dt>{{ t()('mailFolder') }}</dt>
                        <dd>{{ endpoint.folder ?? 'INBOX' }}</dd>
                      } @else {
                        <dt>{{ t()('mailFrom') }}</dt>
                        <dd>
                          <bdi>{{ endpoint.from ?? endpoint.user }}</bdi>
                        </dd>
                      }
                    </dl>
                  } @else {
                    <p class="m-0">{{ t()('mailNotSet') }}</p>
                  }
                </section>
              }
            </div>
          }
          <dl class="entity-details mt-3">
            <dt>{{ t()('mailLastPoll') }}</dt>
            <dd>{{ when(box.lastPollAt) }}</dd>
            <dt>{{ t()('mailLastSuccess') }}</dt>
            <dd>{{ when(box.lastSuccessAt) }}</dd>
            @if (box.lastError; as error) {
              <dt>{{ t()('mailLastError') }}</dt>
              <dd>{{ error }}</dd>
            }
          </dl>
          @if (canTest()) {
            <p
              id="mail-test-help"
              class="mt-3 mb-2 text-sm text-muted-foreground"
            >
              {{ t()('mailTestHelp') }}
            </p>
            <button
              hlmBtn
              type="button"
              aria-describedby="mail-test-help"
              [disabled]="testing()"
              (click)="runTest()"
            >
              <erp-action-icon action="send" />
              {{ t()('mailTest') }}
            </button>
          }
          <erp-feedback
            [tone]="testMessage() === 'busy' ? 'neutral' : 'error'"
            [message]="testMessage() ? t()(testMessage()!) : ''"
          />
        }
      </erp-section>
    }
    @if (canConfigure()) {
      <erp-mail-setup class="mt-6" (changed)="load()" />
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .endpoints {
      display: grid;
      gap: var(--space-4);
      grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
    }
    erp-status-label {
      margin-inline-start: var(--space-2);
    }
  `,
})
export class MailSettings {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  private readonly format = inject(Values).format;
  protected readonly parts = [
    { key: 'imap', label: 'mailInbox' },
    { key: 'smtp', label: 'mailOutbox' },
  ] as const;
  protected readonly mailbox = signal<Mailbox | null>(null);
  protected readonly readMessage = signal<Message | null>('busy');
  protected readonly test = signal<MailboxTest | null>(null);
  protected readonly testMessage = signal<Message | null>(null);
  protected readonly testing = signal(false);
  private readonly permissions = computed(
    () => this.api.grant()?.permissions ?? [],
  );
  private readonly canRead = computed(() =>
    this.permissions().includes(mailGrants.read),
  );
  protected readonly canTest = computed(() =>
    this.permissions().includes(mailGrants.manage),
  );
  protected readonly canConfigure = computed(() =>
    this.permissions().includes(mailGrants.configure),
  );
  private lifetime = new AbortController();

  constructor() {
    effect(() => {
      this.api.scopedContext();
      this.canRead();
      untracked(() => void this.load());
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected async load() {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    const signal = this.lifetime.signal;
    this.mailbox.set(null);
    this.test.set(null);
    this.testMessage.set(null);
    if (!this.canRead()) {
      this.readMessage.set(this.canConfigure() ? null : 'mailDenied');
      return;
    }
    this.readMessage.set('busy');
    const result = await readMailbox(this.api.requestHeaders(), signal);
    if (signal.aborted) return;
    if (result.kind === 'ok') {
      this.mailbox.set(result.value);
      this.readMessage.set(null);
    } else
      this.readMessage.set(
        result.kind === 'denied' ? 'mailDenied' : 'mailUnavailable',
      );
  }

  protected async runTest() {
    if (this.testing()) return;
    const signal = this.lifetime.signal;
    this.testing.set(true);
    this.test.set(null);
    this.testMessage.set('busy');
    const result = await testMailbox(this.api.requestHeaders(), signal);
    if (signal.aborted) return;
    this.testing.set(false);
    if (result.kind === 'ok') {
      this.test.set(result.value);
      this.testMessage.set(null);
    } else
      this.testMessage.set(
        result.kind === 'unconfigured'
          ? 'mailTestUnconfigured'
          : result.kind === 'denied'
            ? 'mailDenied'
            : 'mailTestUnavailable',
      );
  }

  protected security(endpoint: MailEndpoint): Message {
    return `mailSecurity_${endpoint.tls}`;
  }

  protected when(value: string | null) {
    return value ? this.format().instant(value) : this.t()('mailNever');
  }
}
