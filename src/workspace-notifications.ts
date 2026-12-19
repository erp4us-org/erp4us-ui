import {
  computed,
  effect,
  inject,
  Injectable,
  linkedSignal,
  signal,
} from '@angular/core';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import {
  readNotificationCount,
  type NotificationCount,
} from './workspace-notifications-api';

/** A failure of the user's own action in this browser tab, until marked done. */
export interface SessionNotice {
  id: string;
  message: string;
  detail: string;
  occurredAt: string;
  done: boolean;
}

@Injectable({ providedIn: 'root' })
export class WorkspaceNotifications {
  /** Open requests for the notification popup, optionally at one entry. */
  readonly openRequest = signal<{ focus: string | null } | null>(null);
  readonly session = signal<readonly SessionNotice[]>([]);

  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  readonly access = computed(() => {
    if (!this.identity.available()?.workspaceNotifications)
      return { kind: 'disabled' } as const;
    if (!this.api.signedIn()) return { kind: 'unknown' } as const;
    const grant = this.api.grant();
    // Every company member has an inbox; the owner filters what each may see.
    if (!grant) return { kind: 'denied' } as const;
    return {
      kind: 'allowed',
      grant,
      context: this.api.scopedContext(),
    } as const;
  });
  private readonly revision = signal(0);
  private readonly countRequest = computed(() => ({
    access: this.access(),
    revision: this.revision(),
  }));
  private readonly result = linkedSignal<
    ReturnType<typeof this.countRequest>,
    NotificationCount | null
  >({
    source: this.countRequest,
    computation: () => null,
  });
  readonly count = computed(() => {
    const { access } = this.countRequest();
    return access.kind === 'allowed'
      ? (this.result() ?? { kind: 'loading' as const })
      : access;
  });

  constructor() {
    effect((onCleanup) => {
      const request = this.countRequest();
      if (
        request.access.kind !== 'allowed' ||
        !this.api.credentialStillCurrent()
      )
        return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void readNotificationCount(
        this.api.requestHeaders(),
        controller.signal,
      ).then((result) => {
        if (
          !controller.signal.aborted &&
          request === this.countRequest() &&
          this.api.credentialStillCurrent()
        )
          this.result.set(result);
      });
    });
  }

  open(focus: string | null = null): void {
    this.openRequest.set({ focus });
  }

  recordError(message: string, detail = ''): string {
    const id = `session-${crypto.randomUUID()}`;
    const occurredAt = new Date().toISOString();
    this.session.update((list) =>
      [{ id, message, detail, occurredAt, done: false }, ...list].slice(0, 20),
    );
    return id;
  }

  markSessionDone(id: string): void {
    this.session.update((list) =>
      list.map((item) => (item.id === id ? { ...item, done: true } : item)),
    );
  }

  refreshCount(): void {
    this.revision.update((revision) => revision + 1);
  }
}
