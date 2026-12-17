import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  InjectionToken,
  input,
  signal,
  untracked,
  type Signal,
} from '@angular/core';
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
import { PageSearch, type PageSearchContext } from './page-search';
import { PageStepper } from './page-stepper';
import { Preferences } from './preferences';
import { RecordList, RecordCell } from './record-list';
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

/** The Administration area on screen; only its directory lends the central
 * search its context. */
export const ShownAdministrationArea = new InjectionToken<{
  readonly area: Signal<string>;
}>('ShownAdministrationArea');

@Component({
  selector: 'erp-administration-directory',
  imports: [
    Feedback,
    ListPanel,
    StatusLabel,
    RecordList,
    RecordCell,
    PageStepper,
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
      @if (!granted()) {
        <p>{{ t()('adminDirectoryNoGrant') }}</p>
      } @else {
        @if (searched(); as text) {
          <p>
            {{ t()('adminDirectorySearched') }} <bdi>{{ text }}</bdi>
          </p>
        }
        @if (rows(); as result) {
          @if (result.kind === 'users' && result.page.items.length) {
            <erp-record-list
              listId="admin.directory-users"
              [pageOnly]="!!result.page.next_after || cursors().length > 0"
              [caption]="t()('adminUserDirectory')"
              [hideCaption]="true"
              [rows]="result.page.items"
              key="actor_id"
            >
              <ng-template
                [erpCellOf]="result.page.items"
                [sortValue]="(user) => user.display_name"
                erpCell="adminAccountName"
                [label]="t()('adminAccountName')"
                let-user
              >
                @if (user.display_name; as name) {
                  <bdi>{{ name }}</bdi>
                } @else {
                  {{ t()('adminDirectoryUnnamed') }}
                }
                <small class="technical">{{
                  user.actor_id
                }}</small></ng-template
              >
              <ng-template
                [erpCellOf]="result.page.items"
                [sortValue]="(user) => t()(statusLabels[user.account_status])"
                erpCell="adminAccountStatus"
                [label]="t()('adminAccountStatus')"
                let-user
                ><erp-status-label
                  [tone]="
                    user.account_status === 'enabled' ? 'success' : 'neutral'
                  "
                  >{{
                    t()(statusLabels[user.account_status])
                  }}</erp-status-label
                ></ng-template
              >
              <ng-template
                [erpCellOf]="result.page.items"
                [sortValue]="(user) => user.permissions.length"
                erpCell="adminScopePermissions"
                [label]="t()('adminScopePermissions')"
                let-user
                ><details>
                  <summary>
                    {{ user.permissions.length }}
                    {{
                      t()(
                        user.permissions.length === 1
                          ? 'permissionCountOne'
                          : 'adminPermissionCount'
                      )
                    }}
                  </summary>
                  <ul class="technical">
                    @for (permission of user.permissions; track permission) {
                      <li>{{ permission }}</li>
                    }
                  </ul>
                </details></ng-template
              >
            </erp-record-list>
          } @else if (
            result.kind === 'organizations' && result.page.items.length
          ) {
            <erp-record-list
              listId="admin.directory-organizations"
              [pageOnly]="!!result.page.next_after || cursors().length > 0"
              [caption]="t()('adminOrganizationDirectory')"
              [hideCaption]="true"
              [rows]="result.page.items"
              key="organization_id"
            >
              <ng-template
                [erpCellOf]="result.page.items"
                [sortValue]="(organization) => organizationLabel(organization)"
                erpCell="adminOrganization"
                [label]="t()('adminOrganization')"
                let-organization
                ><bdi>{{ organizationLabel(organization) }}</bdi></ng-template
              >
              <ng-template
                [erpCellOf]="result.page.items"
                [sortValue]="(organization) => +isSelected(organization)"
                erpCell="adminScopeState"
                [label]="t()('adminScopeState')"
                let-organization
              >
                @if (isSelected(organization)) {
                  <erp-status-label tone="success">{{
                    t()('adminScopeCurrent')
                  }}</erp-status-label>
                }
              </ng-template>
            </erp-record-list>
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
          @if (result.page.next_after || cursors().length) {
            <erp-page-stepper
              [page]="cursors().length + 1"
              [pageSize]="20"
              [resizable]="false"
              [busy]="busy()"
              [complete]="true"
              [hasNext]="!!result.page.next_after"
              (next)="
                result.page.next_after &&
                  load([...cursors(), result.page.next_after])
              "
              (previous)="load(cursors().slice(0, -1))"
            />
          }
        }
        <erp-feedback
          [tone]="notice() && notice() !== 'busy' ? 'error' : 'neutral'"
          [message]="notice() ? t()(notice()!) : ''"
        />
      }
    </section>
  `,
  styles: `
    small {
      display: block;
      font-weight: normal;
    }
    small,
    .technical,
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
  protected readonly searched = signal('');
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
  protected readonly cursors = signal<readonly string[]>([]);
  private submitted = '';
  // The central search narrows the directory.
  private readonly pageSearchContext: PageSearchContext = {
    label: 'adminUserDirectory',
    placeholder: 'searchPlaceholderUsers',
    url: 'memory',
    available: this.granted,
    query: this.searched.asReadonly(),
    search: (text) => this.search(text),
    clear: () => this.search(''),
  };

  constructor() {
    const pageSearch = inject(PageSearch);
    const shown = inject(ShownAdministrationArea, { optional: true });
    effect(() => {
      if (shown && shown.area() !== this.kind()) {
        pageSearch.release(this.pageSearchContext);
        return;
      }
      const users = this.kind() === 'users';
      this.pageSearchContext.label = users
        ? 'adminUserDirectory'
        : 'adminOrganizationDirectory';
      this.pageSearchContext.placeholder = users
        ? 'searchPlaceholderUsers'
        : 'searchPlaceholderCompanies';
      pageSearch.claim(this.pageSearchContext);
    });
    inject(DestroyRef).onDestroy(() =>
      pageSearch.release(this.pageSearchContext),
    );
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
    this.cursors.set([]);
    this.submitted = '';
    this.searched.set('');
    if (context.scope && context.granted) void this.load([]);
  }

  private search(value: string) {
    const text = value.trim();
    const q = text ? directorySearch(text) : '';
    if (q === null) {
      this.notice.set('adminDirectoryInvalid');
      return;
    }
    this.submitted = q;
    this.searched.set(text);
    void this.load([]);
  }

  protected async load(cursors: readonly string[]) {
    const after = cursors.at(-1) ?? null;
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
      this.cursors.set(cursors);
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
