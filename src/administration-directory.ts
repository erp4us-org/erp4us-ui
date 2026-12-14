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
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideSearch,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  directorySearch,
  identityDirectoryGrant,
  readDirectoryOrganizations,
  readDirectoryUsers,
  type AccountStatus,
  type DirectoryFailure,
  type DirectoryOrganization,
  type DirectoryPage,
  type DirectoryUser,
} from './identity-directory-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { TableScroll } from './table-scroll';
import { Feedback, ListPanel, StatusLabel } from './ui';

type Kind = 'users' | 'organizations';
type Rows =
  | { kind: 'users'; page: DirectoryPage<DirectoryUser> }
  | { kind: 'organizations'; page: DirectoryPage<DirectoryOrganization> };

const failures = {
  users: {
    denied: 'adminDirectoryDenied',
    invalid: 'adminDirectoryInvalid',
    disabled: 'adminDirectoryDisabled',
    busy: 'adminDirectoryBusy',
    unavailable: 'adminDirectoryUnavailable',
    failed: 'adminDirectoryFailed',
  },
  organizations: {
    denied: 'adminDirectoryDenied',
    invalid: 'adminDirectoryInvalid',
    disabled: 'adminDirectoryMissing',
    busy: 'adminDirectoryBusy',
    unavailable: 'adminDirectoryUnavailable',
    failed: 'adminDirectoryFailed',
  },
} as const satisfies Record<Kind, Record<DirectoryFailure, Message>>;

const statusLabels = {
  enabled: 'adminAccountEnabled',
  disabled: 'adminAccountDisabled',
  not_found: 'adminAccountNotFound',
  unknown: 'adminAccountUnknown',
} as const satisfies Record<AccountStatus, Message>;

@Component({
  selector: 'erp-administration-directory',
  imports: [
    Feedback,
    ListPanel,
    ReactiveFormsModule,
    StatusLabel,
    TableScroll,
    LucideArrowLeft,
    LucideArrowRight,
    LucideSearch,
  ],
  template: `
    <section
      erpListPanel
      [headingId]="kind() + '-directory-title'"
      [attr.aria-labelledby]="kind() + '-directory-title'"
      [title]="
        t()(
          kind() === 'users'
            ? 'adminUserDirectory'
            : 'adminOrganizationDirectory'
        )
      "
    >
      <p>
        {{
          t()(
            kind() === 'users'
              ? 'adminUserDirectoryIntro'
              : 'adminOrganizationDirectoryIntro'
          )
        }}
      </p>
      @if (!granted()) {
        <p>{{ t()('adminDirectoryNoGrant') }}</p>
      } @else {
        <form
          class="directory-search"
          (submit)="$event.preventDefault(); search()"
        >
          <label [for]="kind() + '-directory-search'">{{
            t()(
              kind() === 'users'
                ? 'adminDirectorySearchUsers'
                : 'adminDirectorySearchOrganizations'
            )
          }}</label>
          <input
            [id]="kind() + '-directory-search'"
            [formControl]="term"
            maxlength="120"
            autocomplete="off"
          />
          <button type="submit" [disabled]="busy()">
            <svg lucideSearch aria-hidden="true"></svg
            >{{ t()('adminDirectorySearch') }}
          </button>
        </form>
        @if (rows(); as result) {
          @if (result.kind === 'users' && result.page.items.length) {
            <erp-table-scroll [labelledBy]="kind() + '-directory-title'">
              <table
                class="workspace-table"
                [attr.aria-labelledby]="kind() + '-directory-title'"
              >
                <thead>
                  <tr>
                    <th scope="col">{{ t()('adminAccountName') }}</th>
                    <th scope="col">{{ t()('adminAccountStatus') }}</th>
                    <th scope="col">{{ t()('adminScopePermissions') }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (user of result.page.items; track user.actor_id) {
                    <tr>
                      <th scope="row">
                        @if (user.display_name; as name) {
                          <bdi>{{ name }}</bdi>
                        } @else {
                          {{ t()('adminDirectoryUnnamed') }}
                        }
                        <small class="technical">{{ user.actor_id }}</small>
                      </th>
                      <td>
                        <erp-status-label
                          [tone]="
                            user.account_status === 'enabled'
                              ? 'success'
                              : 'neutral'
                          "
                          >{{
                            t()(statusLabels[user.account_status])
                          }}</erp-status-label
                        >
                      </td>
                      <td>
                        <details>
                          <summary>
                            {{ user.permissions.length }}
                            {{ t()('adminPermissionCount') }}
                          </summary>
                          <ul class="technical">
                            @for (
                              permission of user.permissions;
                              track permission
                            ) {
                              <li>{{ permission }}</li>
                            }
                          </ul>
                        </details>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </erp-table-scroll>
          } @else if (
            result.kind === 'organizations' && result.page.items.length
          ) {
            <erp-table-scroll [labelledBy]="kind() + '-directory-title'">
              <table
                class="workspace-table"
                [attr.aria-labelledby]="kind() + '-directory-title'"
              >
                <thead>
                  <tr>
                    <th scope="col">{{ t()('adminOrganization') }}</th>
                    <th scope="col">{{ t()('adminScopeState') }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (
                    organization of result.page.items;
                    track organization.organization_id
                  ) {
                    <tr>
                      <th scope="row">
                        <bdi>{{ organizationLabel(organization) }}</bdi>
                        <small class="technical">{{
                          organization.organization_id
                        }}</small>
                      </th>
                      <td>
                        @if (isSelected(organization)) {
                          <erp-status-label tone="success">{{
                            t()('adminScopeCurrent')
                          }}</erp-status-label>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </erp-table-scroll>
          } @else {
            <p>
              {{
                t()(
                  result.page.next_after
                    ? 'adminDirectoryMore'
                    : 'adminDirectoryEmpty'
                )
              }}
            </p>
          }
          @if (result.page.items.length && result.page.next_after) {
            <p>{{ t()('adminDirectoryMoreHint') }}</p>
          }
          <div class="directory-pages">
            @if (cursor()) {
              <button type="button" [disabled]="busy()" (click)="first()">
                <svg lucideArrowLeft aria-hidden="true"></svg
                >{{ t()('adminDirectoryFirst') }}
              </button>
            }
            @if (result.page.next_after; as next) {
              <button type="button" [disabled]="busy()" (click)="load(next)">
                <svg lucideArrowRight aria-hidden="true"></svg
                >{{ t()('nextPage') }}
              </button>
            }
          </div>
        }
        <erp-feedback
          [tone]="notice() && notice() !== 'busy' ? 'error' : 'neutral'"
          [message]="notice() ? t()(notice()!) : ''"
        />
      }
    </section>
  `,
  styles: `
    .directory-search,
    .directory-pages {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: var(--space-2);
    }
    .directory-search label {
      flex-basis: 100%;
    }
    .directory-search input {
      flex: 1 1 14rem;
      min-inline-size: 0;
    }
    th small {
      display: block;
      font-weight: normal;
    }
    /* Scroll the table inside its card instead of breaking references. */
    table {
      overflow-wrap: normal;
    }
    th small,
    td .technical,
    summary {
      white-space: nowrap;
    }
    details ul {
      margin-block: var(--space-2) 0;
      padding-inline-start: var(--space-4);
    }
  `,
})
export class AdministrationDirectory {
  readonly kind = input.required<Kind>();
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly statusLabels = statusLabels;
  protected readonly term = new FormControl('', { nonNullable: true });
  protected readonly granted = computed(
    () =>
      this.api.grant()?.permissions.includes(identityDirectoryGrant) ?? false,
  );
  private readonly context = computed(() => ({
    scope: this.api.scopedContext(),
    granted: this.granted(),
    kind: this.kind(),
  }));
  private currentContext?: ReturnType<typeof this.context>;
  private lifetime = new AbortController();
  protected readonly busy = signal(false);
  protected readonly notice = signal<Message | null>(null);
  protected readonly rows = signal<Rows | null>(null);
  protected readonly cursor = signal<string | null>(null);
  private submitted = '';

  constructor() {
    effect(() => {
      const context = this.context();
      untracked(() => this.enter(context));
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  private enter(context: ReturnType<typeof this.context>) {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    this.currentContext = context;
    this.busy.set(false);
    this.rows.set(null);
    this.notice.set(null);
    this.cursor.set(null);
    this.submitted = '';
    this.term.reset();
    if (context.scope && context.granted) void this.load(null);
  }

  protected search() {
    const text = this.term.value.trim();
    const q = text ? directorySearch(text) : '';
    if (q === null) {
      this.notice.set('adminDirectoryInvalid');
      return;
    }
    this.submitted = q;
    void this.load(null);
  }

  protected first() {
    void this.load(null);
  }

  protected async load(after: string | null) {
    const grant = this.api.grant();
    const signal = this.lifetime.signal;
    if (!grant || !this.granted() || this.busy() || signal.aborted) return;
    this.busy.set(true);
    this.notice.set('busy');
    const query = { q: this.submitted, after };
    const headers = this.api.requestHeaders();
    const kind = this.kind();
    const result =
      kind === 'users'
        ? await readDirectoryUsers(query, headers, signal).then((read) =>
            read.kind === 'ok'
              ? ({ kind: 'users', page: read.page } as const)
              : read,
          )
        : await readDirectoryOrganizations(
            grant.tenant_id,
            query,
            headers,
            signal,
          ).then((read) =>
            read.kind === 'ok'
              ? ({ kind: 'organizations', page: read.page } as const)
              : read,
          );
    if (
      signal.aborted ||
      this.context() !== this.currentContext ||
      !this.api.credentialStillCurrent()
    )
      return;
    this.busy.set(false);
    if (result.kind === 'users' || result.kind === 'organizations') {
      this.rows.set(result);
      this.cursor.set(after);
      this.notice.set(null);
      return;
    }
    this.rows.set(null);
    this.notice.set(failures[kind][result.kind]);
  }

  protected organizationLabel(row: DirectoryOrganization) {
    const names = [row.tenant_name, row.organization_name].filter(
      (name): name is string => name !== null,
    );
    return names.length ? names.join(' / ') : this.t()('adminUnnamedScope');
  }

  protected isSelected(row: DirectoryOrganization) {
    const grant = this.api.grant();
    return (
      grant?.tenant_id === row.tenant_id &&
      grant.organization_id === row.organization_id
    );
  }
}
