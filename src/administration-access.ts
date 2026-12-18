import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Validators } from '@angular/forms';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { HlmTableImports } from '@spartan-ng/helm/table';
import {
  addAccessUser,
  changeAccessRole,
  changeAccessUser,
  createAccessRole,
  deleteAccessRole,
  readAccessPermissions,
  readAccessRoles,
  readAccessUsers,
  removeAccessUser,
  resetAccessPassword,
  setAccessUserRoles,
  usersManageGrant,
  type AccessArea,
  type AccessCall,
  type AccessFailure,
  type AccessRole,
  type AccessUser,
} from './access-api';
import { ADMINISTRATION_DETAILS_STYLE } from './administration-format';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { PageSearch, type PageSearchContext } from './page-search';
import { Preferences } from './preferences';
import { RecordList, RecordCell } from './record-list';
import { TableScroll } from './table-scroll';
import { SortHeading, TableSort } from './table-sort';
import { Feedback, ListPanel, StatusLabel } from './ui';
import { BrowserIdentity } from './browser-identity';
import { Values } from './values';
import { readAbsences } from './workspace-tasks-api';
import { AbsenceDialog } from './workspace-tasks';

type Notice = { tone: 'success' | 'error' | 'neutral'; text: string };

const failureText = {
  denied: 'accessDenied',
  missing: 'accessMissing',
  conflict: 'accessConflict',
  invalid: 'accessInvalid',
  unavailable: 'accessUnavailable',
  unknown: 'accessUnknown',
} as const satisfies Record<Exclude<AccessFailure['kind'], 'lockout'>, Message>;

/** Shared loading of the selected company's access data. */
function accessContext() {
  const api = inject(ArticleApi);
  const granted = computed(
    () => api.grant()?.permissions.includes(usersManageGrant) ?? false,
  );
  return computed(() => ({
    granted: granted(),
    generation: api.credentialGeneration(),
    headers: api.requestHeaders(),
  }));
}

/** Reads the session again once a change of one's own access applies. */
function reloadLater(api: ArticleApi, seconds: number | null) {
  setTimeout(() => void api.reloadSession(), (seconds ?? 1) * 1000);
}

/** The first password, shown once with a copy button. */
@Component({
  selector: 'erp-first-password',
  imports: [ActionIcon, HlmButtonImports],
  template: `
    <div class="first-password" role="group" [attr.aria-label]="label()">
      <p class="m-0 font-semibold">{{ label() }}</p>
      <p class="secret">
        <code>{{ password() }}</code>
        <button
          hlmBtn
          size="sm"
          variant="outline"
          type="button"
          (click)="copy()"
        >
          <erp-action-icon action="copy" />
          {{ t()(copied() ? 'accessCopied' : 'accessCopy') }}
        </button>
      </p>
      <p class="m-0 text-sm text-muted-foreground">
        {{ t()('accessPasswordOnce') }}
      </p>
    </div>
  `,
  styles: `
    .first-password {
      display: grid;
      gap: var(--space-2);
      padding: var(--space-3);
      border: 1px solid var(--edge);
      border-inline-start: 3px solid var(--warning);
      border-radius: var(--radius);
      background: var(--surface);
    }
    .secret {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
    }
    code {
      font-size: 1.05rem;
      overflow-wrap: anywhere;
      user-select: all;
    }
  `,
})
export class FirstPassword {
  readonly password = input.required<string>();
  readonly label = input.required<string>();
  readonly t = inject(Preferences).t;
  readonly copied = signal(false);

  async copy() {
    try {
      await navigator.clipboard.writeText(this.password());
      this.copied.set(true);
    } catch {
      this.copied.set(false);
    }
  }
}

function userName(user: AccessUser) {
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ');
  return name || user.email || user.username;
}

@Component({
  selector: 'erp-administration-users',
  imports: [
    AbsenceDialog,
    ActionIcon,
    Feedback,
    FirstPassword,
    HlmButtonImports,
    HlmInputImports,
    HlmLabelImports,
    ListPanel,
    ReactiveFormsModule,
    StatusLabel,
    RecordList,
    RecordCell,
  ],
  template: `
    @if (!context().granted) {
      <p class="card">{{ t()('accessNoGrant') }}</p>
    } @else {
      <section
        erpListPanel
        headingId="access-users-title"
        aria-labelledby="access-users-title"
        [title]="t()('accessPeople')"
      >
        @if (loadError(); as error) {
          <erp-feedback tone="error" [message]="error" />
        } @else if (!users()) {
          <erp-feedback [message]="t()('busy')" />
        } @else {
          @if (query()) {
            <p>
              {{ t()('accessSearched') }} <bdi>{{ query() }}</bdi>
            </p>
          }
          @if (shown().length) {
            <erp-record-list
              listId="admin.users"
              [caption]="t()('accessPeople')"
              [hideCaption]="true"
              [rows]="shown()"
              key="id"
              [expandedKey]="open()"
            >
              <ng-template
                [erpCellOf]="shown()"
                [sortValue]="(user) => name(user)"
                erpCell="accessName"
                [label]="t()('accessName')"
                let-user
              >
                <bdi>{{ name(user) }}</bdi>
                @if (user.email; as email) {
                  <small class="text-muted-foreground"
                    ><bdi>{{ email }}</bdi></small
                  >
                }
              </ng-template>
              <ng-template
                [erpCellOf]="shown()"
                [sortValue]="(user) => roleNames(user.roles)"
                erpCell="accessRoles"
                [label]="t()('accessRoles')"
                let-user
              >
                {{ roleNames(user.roles) || t()('accessNoRoles') }}
              </ng-template>
              <ng-template
                [erpCellOf]="shown()"
                [sortValue]="
                  (user) =>
                    t()(
                      user.enabled
                        ? 'adminAccountEnabled'
                        : 'adminAccountDisabled'
                    )
                "
                erpCell="adminAccountStatus"
                [label]="t()('adminAccountStatus')"
                let-user
              >
                <erp-status-label
                  [tone]="user.enabled ? 'success' : 'neutral'"
                  >{{
                    t()(
                      user.enabled
                        ? 'adminAccountEnabled'
                        : 'adminAccountDisabled'
                    )
                  }}</erp-status-label
                >
                @if (absentText(user); as away) {
                  <erp-status-label tone="warning" class="ms-1">{{
                    away
                  }}</erp-status-label>
                }
              </ng-template>
              <ng-template
                [erpCellOf]="shown()"
                [sortValue]="(user) => user.lastSignIn"
                erpCell="accessLastSignIn"
                [label]="t()('accessLastSignIn')"
                let-user
              >
                {{ signedIn(user.lastSignIn) }}
              </ng-template>
              <ng-template
                [erpCellOf]="shown()"
                erpCell="accessManage"
                [label]="t()('accessManage')"
                let-user
                hiddenLabel
              >
                <button
                  hlmBtn
                  size="sm"
                  variant="outline"
                  type="button"
                  [attr.aria-expanded]="open() === user.id"
                  [attr.aria-label]="t()('accessManage') + ' ' + name(user)"
                  (click)="toggle(user)"
                >
                  <erp-action-icon action="edit" />
                  {{ t()('accessManage') }}
                </button>
                @if (absenceAvailable()) {
                  @let away = t()('accessAbsence');
                  <button
                    hlmBtn
                    size="icon-sm"
                    variant="ghost"
                    type="button"
                    class="ms-1"
                    [title]="away"
                    [attr.aria-label]="away + ' ' + name(user)"
                    (click)="openAbsence(user)"
                  >
                    <erp-action-icon action="absent" />
                  </button>
                }
              </ng-template>
              <ng-template [erpCellOf]="shown()" erpCell="detail" let-user>
                <div class="editor" role="group" [attr.aria-label]="name(user)">
                  <fieldset [disabled]="busy()">
                    <legend>{{ t()('accessRoles') }}</legend>
                    <div class="choices">
                      @for (role of roles(); track role.id) {
                        <label>
                          <input
                            type="checkbox"
                            [checked]="picked().has(role.id)"
                            (change)="pick(role.id)"
                          />
                          {{ role.name }}
                        </label>
                      }
                    </div>
                    <div class="actions">
                      <button
                        hlmBtn
                        type="button"
                        [disabled]="!rolesChanged(user)"
                        (click)="saveRoles(user)"
                      >
                        <erp-action-icon action="save" />
                        {{ t()('accessSaveRoles') }}
                      </button>
                    </div>
                  </fieldset>
                  @if (confirming(); as step) {
                    <div class="confirm" role="group">
                      <p class="m-0">
                        {{ t()(confirmText[step]) }}
                      </p>
                      <div class="actions">
                        <button
                          hlmBtn
                          type="button"
                          [variant]="
                            step === 'remove' ? 'destructive' : 'default'
                          "
                          [disabled]="busy()"
                          (click)="run(user, step)"
                        >
                          <erp-action-icon action="confirm" />
                          {{ t()(confirmAction[step]) }}
                        </button>
                        <button
                          hlmBtn
                          variant="outline"
                          type="button"
                          (click)="confirming.set(null)"
                        >
                          <erp-action-icon action="cancel" />
                          {{ t()('accessCancel') }}
                        </button>
                      </div>
                    </div>
                  } @else {
                    <div class="actions">
                      <button
                        hlmBtn
                        variant="outline"
                        type="button"
                        [disabled]="busy()"
                        (click)="
                          confirming.set(user.enabled ? 'disable' : 'enable')
                        "
                      >
                        <erp-action-icon action="power" />
                        {{
                          t()(user.enabled ? 'accessDisable' : 'accessEnable')
                        }}
                      </button>
                      <button
                        hlmBtn
                        variant="outline"
                        type="button"
                        [disabled]="busy()"
                        (click)="confirming.set('reset')"
                      >
                        <erp-action-icon action="lock" />
                        {{ t()('accessResetPassword') }}
                      </button>
                      <button
                        hlmBtn
                        variant="outline"
                        type="button"
                        class="text-destructive"
                        [disabled]="busy()"
                        (click)="confirming.set('remove')"
                      >
                        <erp-action-icon action="delete" />
                        {{ t()('accessRemove') }}
                      </button>
                    </div>
                  }
                  @if (password(); as secret) {
                    <erp-first-password
                      [password]="secret"
                      [label]="t()('accessNewPassword')"
                    />
                  }
                  @if (notice(); as note) {
                    <erp-feedback [tone]="note.tone" [message]="note.text" />
                  }
                </div> </ng-template
            ></erp-record-list>
          } @else {
            <p>{{ t()('accessNoUsers') }}</p>
          }
          @if (open() === null && notice(); as note) {
            <erp-feedback [tone]="note.tone" [message]="note.text" />
          }
        }
      </section>
      <section
        erpListPanel
        headingId="access-add-title"
        aria-labelledby="access-add-title"
        [title]="t()('accessAddUser')"
      >
        <form
          class="grid gap-3"
          [formGroup]="form"
          novalidate
          (ngSubmit)="add()"
        >
          <fieldset class="fields" [disabled]="adding()">
            <p class="field">
              <label hlmLabel for="access-first-name">{{
                t()('accessFirstName')
              }}</label>
              <input
                hlmInput
                id="access-first-name"
                formControlName="first_name"
                autocomplete="off"
                maxlength="100"
                required
              />
            </p>
            <p class="field">
              <label hlmLabel for="access-last-name">{{
                t()('accessLastName')
              }}</label>
              <input
                hlmInput
                id="access-last-name"
                formControlName="last_name"
                autocomplete="off"
                maxlength="100"
                required
              />
            </p>
            <p class="field wide">
              <label hlmLabel for="access-email">{{
                t()('accessEmail')
              }}</label>
              <input
                hlmInput
                id="access-email"
                type="email"
                formControlName="email"
                autocomplete="off"
                maxlength="254"
                required
                [attr.aria-invalid]="addError() === 'duplicate' || null"
              />
            </p>
          </fieldset>
          <fieldset [disabled]="adding()">
            <legend>{{ t()('accessRoles') }}</legend>
            <div class="choices">
              @for (role of roles(); track role.id) {
                <label>
                  <input
                    type="checkbox"
                    [checked]="newRoles().has(role.id)"
                    (change)="pickNew(role.id)"
                  />
                  {{ role.name }}
                </label>
              }
            </div>
          </fieldset>
          <div class="actions">
            <button hlmBtn type="submit" [disabled]="adding()">
              <erp-action-icon action="create" />
              {{ t()('accessAdd') }}
            </button>
          </div>
        </form>
        @if (created(); as result) {
          <erp-first-password
            [password]="result.password"
            [label]="t()('accessFirstPasswordFor') + ' ' + result.name"
          />
        }
        @if (addNotice(); as note) {
          <erp-feedback [tone]="note.tone" [message]="note.text" />
        }
      </section>
    }
    <erp-absence-dialog #absence (saved)="absenceSaved($event)" />
  `,
  styles: [
    ADMINISTRATION_DETAILS_STYLE,
    `
      :host {
        display: grid;
        gap: var(--content-gap);
      }
      small {
        font-weight: normal;
      }
      .editor {
        display: grid;
        gap: var(--space-3);
        max-inline-size: 48rem;
      }
      .choices {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-2) var(--space-4);
        margin-block: var(--space-2);
      }
      .choices label {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        margin: 0;
        font-weight: normal;
      }
      .choices input {
        inline-size: auto;
      }
      .confirm {
        display: grid;
        gap: var(--space-2);
        padding: var(--space-3);
        border: 1px solid var(--edge);
        border-radius: var(--radius);
      }
      .fields {
        display: grid;
        gap: var(--space-3);
        grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
        max-inline-size: 48rem;
      }
      .field {
        display: grid;
        gap: var(--space-1);
        margin: 0;
      }
      .wide {
        grid-column: 1 / -1;
      }
      form .actions {
        margin: 0;
      }
    `,
  ],
})
export class AdministrationUsers {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly format = inject(Values).format;
  private readonly absenceDialog = viewChild.required<AbsenceDialog>('absence');
  /** Who is away today (Registry workspace, erp4us#826). */
  readonly absences = signal<ReadonlyMap<string, string | null>>(new Map());
  // Away only matters where several people share the work.
  readonly absenceAvailable = computed(
    () =>
      !!this.identity.available()?.workspacePreferences &&
      (this.users()?.length ?? 0) > 1,
  );
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  readonly context = accessContext();
  private lifetime = new AbortController();

  readonly users = signal<AccessUser[] | null>(null);
  readonly roles = signal<AccessRole[]>([]);
  readonly seconds = signal<number | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly query = signal('');
  readonly shown = computed(() => {
    const text = this.query().trim().toLocaleLowerCase();
    const all = this.users() ?? [];
    if (!text) return all;
    return all.filter((user) =>
      [user.firstName, user.lastName, user.email, user.username].some((value) =>
        value?.toLocaleLowerCase().includes(text),
      ),
    );
  });

  readonly open = signal<string | null>(null);
  readonly picked = signal(new Set<string>());
  readonly confirming = signal<
    'disable' | 'enable' | 'reset' | 'remove' | null
  >(null);
  readonly busy = signal(false);
  readonly notice = signal<Notice | null>(null);
  readonly password = signal<string | null>(null);

  readonly form = new FormGroup({
    first_name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    last_name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
  });
  readonly newRoles = signal(new Set<string>());
  readonly adding = signal(false);
  readonly addError = signal<'duplicate' | null>(null);
  readonly addNotice = signal<Notice | null>(null);
  readonly created = signal<{ name: string; password: string } | null>(null);

  readonly confirmText = {
    disable: 'accessConfirmDisable',
    enable: 'accessConfirmEnable',
    reset: 'accessConfirmReset',
    remove: 'accessConfirmRemove',
  } as const satisfies Record<string, Message>;
  readonly confirmAction = {
    disable: 'accessDisable',
    enable: 'accessEnable',
    reset: 'accessResetPassword',
    remove: 'accessRemove',
  } as const satisfies Record<string, Message>;

  private readonly searchContext: PageSearchContext = {
    label: 'accessPeople',
    placeholder: 'searchPlaceholderUsers',
    url: 'memory',
    available: computed(() => this.context().granted),
    query: this.query.asReadonly(),
    search: (text) => this.query.set(text.trim()),
    clear: () => this.query.set(''),
  };

  constructor() {
    inject(PageSearch).register(this.searchContext);
    effect(() => {
      const context = this.context();
      untracked(() => void this.load(context.granted));
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  private request(): AccessCall {
    return {
      headers: this.api.requestHeaders(),
      signal: this.lifetime.signal,
    };
  }

  private async load(granted: boolean, keepNotice = false) {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    if (!keepNotice) {
      this.notice.set(null);
      this.open.set(null);
      this.password.set(null);
    }
    this.users.set(null);
    this.loadError.set(null);
    if (!granted) return;
    const request = this.request();
    const [users, roles] = await Promise.all([
      readAccessUsers(request),
      readAccessRoles(request),
    ]);
    if (request.signal.aborted) return;
    if (users.kind !== 'ok' || roles.kind !== 'ok') {
      const failed = users.kind !== 'ok' ? users : roles;
      this.loadError.set(this.failure(failed as AccessFailure));
      return;
    }
    this.roles.set(roles.value);
    this.seconds.set(users.value.seconds);
    this.users.set(users.value.users);
    void this.loadAbsences(request);
  }

  private async loadAbsences(request: AccessCall) {
    this.absences.set(new Map());
    if (!this.identity.available()?.workspacePreferences) return;
    const read = await readAbsences(request);
    if (!request.signal.aborted && read.kind === 'ok')
      this.absences.set(read.value);
  }

  absentText(user: AccessUser) {
    const id = user.id.toLowerCase();
    if (!this.absences().has(id)) return null;
    const until = this.absences().get(id);
    return until
      ? this.t()('accessAbsentUntil').replace(
          '{date}',
          this.format().date(until),
        )
      : this.t()('accessAbsent');
  }

  openAbsence(user: AccessUser) {
    const id = user.id.toLowerCase();
    const away = this.absences().has(id);
    this.absenceDialog().open(
      { absent: away, until: away ? (this.absences().get(id) ?? null) : null },
      { id: user.id, name: userName(user) },
    );
  }

  absenceSaved(event: {
    userId: string | null;
    absence: { absent: boolean; until: string | null };
  }) {
    if (!event.userId) return;
    const id = event.userId.toLowerCase();
    const user = this.users()?.find((row) => row.id.toLowerCase() === id);
    this.absences.update((current) => {
      const next = new Map(current);
      if (event.absence.absent) next.set(id, event.absence.until);
      else next.delete(id);
      return next;
    });
    if (user)
      this.notice.set({
        tone: 'success',
        text: this.t()(
          event.absence.absent ? 'absenceSavedAway' : 'absenceSavedBack',
        ).replace('{name}', userName(user)),
      });
  }

  private failure(result: AccessFailure) {
    return result.kind === 'lockout'
      ? result.detail
      : this.t()(failureText[result.kind]);
  }

  private effectText(seconds = this.seconds()) {
    return seconds
      ? this.t()('accessTakesEffect').replace('{seconds}', String(seconds))
      : '';
  }

  name(user: AccessUser) {
    return userName(user);
  }

  roleNames(ids: readonly string[]) {
    const roles = this.roles();
    return ids
      .map((id) => roles.find((role) => role.id === id)?.name ?? id)
      .join(', ');
  }

  signedIn(value: string | null) {
    if (!value) return this.t()('accessNever');
    const time = Date.parse(value);
    if (Number.isNaN(time)) return this.t()('accessNever');
    return new Intl.DateTimeFormat(this.preferences.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(time);
  }

  toggle(user: AccessUser) {
    this.confirming.set(null);
    this.notice.set(null);
    this.password.set(null);
    if (this.open() === user.id) {
      this.open.set(null);
      return;
    }
    this.open.set(user.id);
    this.picked.set(new Set(user.roles));
  }

  pick(id: string) {
    this.picked.update((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  pickNew(id: string) {
    this.newRoles.update((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  rolesChanged(user: AccessUser) {
    const picked = this.picked();
    return (
      picked.size !== user.roles.length ||
      user.roles.some((role) => !picked.has(role))
    );
  }

  private own(user: AccessUser) {
    return user.id.toLowerCase() === this.api.actorId();
  }

  private replace(user: AccessUser) {
    this.users.update((users) =>
      users ? users.map((row) => (row.id === user.id ? user : row)) : users,
    );
  }

  async saveRoles(user: AccessUser) {
    const roles = this.roles()
      .map((role) => role.id)
      .filter((id) => this.picked().has(id));
    this.busy.set(true);
    this.notice.set(null);
    const result = await setAccessUserRoles(user.id, roles, this.request());
    this.busy.set(false);
    if (result.kind !== 'ok') {
      this.notice.set({ tone: 'error', text: this.failure(result) });
      return;
    }
    this.replace(result.value);
    this.notice.set({
      tone: 'success',
      text: `${this.t()('accessRolesSaved')} ${this.effectText()}`,
    });
    if (this.own(user)) reloadLater(this.api, this.seconds());
  }

  async run(user: AccessUser, step: 'disable' | 'enable' | 'reset' | 'remove') {
    this.busy.set(true);
    this.notice.set(null);
    this.password.set(null);
    const request = this.request();
    const result =
      step === 'reset'
        ? await resetAccessPassword(user.id, request)
        : step === 'remove'
          ? await removeAccessUser(user.id, request)
          : await changeAccessUser(user.id, step, request);
    this.busy.set(false);
    this.confirming.set(null);
    if (result.kind !== 'ok') {
      this.notice.set({ tone: 'error', text: this.failure(result) });
      return;
    }
    if (step === 'reset') {
      this.password.set(result.value as string);
      this.notice.set({ tone: 'success', text: this.t()('accessResetDone') });
      return;
    }
    if (step === 'remove') {
      this.open.set(null);
      this.users.update((users) =>
        users ? users.filter((row) => row.id !== user.id) : users,
      );
      this.notice.set({
        tone: 'success',
        text: `${this.t()('accessRemoved').replace('{name}', userName(user))}`,
      });
      return;
    }
    this.replace({ ...user, enabled: step === 'enable' });
    this.notice.set({
      tone: 'success',
      text:
        step === 'disable'
          ? this.t()('accessDisabledNow')
          : `${this.t()('accessEnabledNow')} ${this.effectText()}`,
    });
  }

  async add() {
    this.addNotice.set(null);
    this.addError.set(null);
    this.created.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.addNotice.set({ tone: 'error', text: this.t()('accessFixForm') });
      return;
    }
    const value = this.form.getRawValue();
    const person = {
      first_name: value.first_name.trim(),
      last_name: value.last_name.trim(),
      email: value.email.trim(),
      roles: this.roles()
        .map((role) => role.id)
        .filter((id) => this.newRoles().has(id)),
    };
    this.adding.set(true);
    const result = await addAccessUser(person, this.request());
    this.adding.set(false);
    if (result.kind !== 'ok') {
      if (result.kind === 'conflict') this.addError.set('duplicate');
      this.addNotice.set({
        tone: 'error',
        text:
          result.kind === 'conflict'
            ? this.t()('accessDuplicateEmail')
            : this.failure(result),
      });
      return;
    }
    const { user, password, seconds } = result.value;
    this.users.update((users) => (users ? [...users, user] : [user]));
    this.created.set({ name: userName(user), password });
    this.addNotice.set({
      tone: 'success',
      text: `${this.t()('accessAdded')} ${this.effectText(seconds)}`,
    });
    this.form.reset();
    this.newRoles.set(new Set());
  }
}

@Component({
  selector: 'erp-administration-roles',
  imports: [
    HlmNativeSelectImports,
    HlmTableImports,
    ActionIcon,
    Feedback,
    HlmButtonImports,
    HlmInputImports,
    HlmLabelImports,
    ListPanel,
    ReactiveFormsModule,
    StatusLabel,
    RecordList,
    RecordCell,
    TableScroll,
    SortHeading,
  ],
  template: `
    @if (!context().granted) {
      <p class="card">{{ t()('accessNoGrant') }}</p>
    } @else if (loadError(); as error) {
      <erp-feedback tone="error" [message]="error" />
    } @else if (!areas()) {
      <erp-feedback [message]="t()('busy')" />
    } @else {
      <section
        erpListPanel
        headingId="access-matrix-title"
        aria-labelledby="access-matrix-title"
        [title]="t()('accessMatrix')"
      >
        @if (anyNew()) {
          <p class="new-hint">
            <span class="new-mark">{{ t()('accessNew') }}</span>
            {{ t()('accessNewHint') }}
          </p>
        }
        <div
          class="save-bar"
          role="group"
          [attr.aria-label]="t()('accessMatrix')"
        >
          <span>
            @if (dirty().length) {
              {{ t()('accessUnsaved') }} {{ dirtyNames() }}
              @if (changesDefault()) {
                <small class="changed block" role="status">{{
                  t()('accessDefaultWarning')
                }}</small>
              }
            } @else {
              {{ t()('accessNoChanges') }}
            }
          </span>
          <span class="actions">
            <button
              hlmBtn
              type="button"
              [disabled]="!dirty().length || saving()"
              (click)="save()"
            >
              <erp-action-icon action="save" />
              {{ t()('accessSaveChanges') }}
            </button>
            <button
              hlmBtn
              variant="outline"
              type="button"
              [disabled]="!dirty().length || saving()"
              (click)="discard()"
            >
              <erp-action-icon action="undo" />
              {{ t()('accessDiscard') }}
            </button>
          </span>
        </div>
        @if (notice(); as note) {
          <erp-feedback [tone]="note.tone" [message]="note.text" />
        }
        <erp-table-scroll labelledBy="access-matrix-title">
          <table hlmTable class="matrix" aria-labelledby="access-matrix-title">
            <thead hlmTHead class="bg-muted">
              <tr hlmTr>
                <th
                  hlmTh
                  scope="col"
                  [attr.aria-sort]="matrixOrder.direction('permission')"
                >
                  <erp-sort-heading [order]="matrixOrder" column="permission">{{
                    t()('accessPermission')
                  }}</erp-sort-heading>
                </th>
                @for (role of roles(); track role.id) {
                  <th
                    hlmTh
                    scope="col"
                    class="role"
                    [attr.aria-sort]="matrixOrder.direction(role.id)"
                  >
                    <erp-sort-heading
                      [order]="matrixOrder"
                      [column]="role.id"
                      >{{ role.name }}</erp-sort-heading
                    >
                    @if (dirtyIds().has(role.id)) {
                      <small class="changed">{{ t()('accessChanged') }}</small>
                    }
                  </th>
                }
              </tr>
            </thead>
            @for (area of sortedAreas(); track area.id) {
              <tbody hlmTBody>
                <tr hlmTr class="area">
                  <th
                    hlmTh
                    scope="colgroup"
                    [attr.colspan]="roles().length + 1"
                  >
                    {{ area.label }}
                  </th>
                </tr>
                @for (permission of area.permissions; track permission.id) {
                  <tr hlmTr>
                    <th hlmTh scope="row">{{ permission.label }}</th>
                    @for (role of roles(); track role.id) {
                      <td hlmTd class="cell">
                        <label>
                          <input
                            type="checkbox"
                            [checked]="has(role.id, permission.id)"
                            [disabled]="saving()"
                            [attr.aria-label]="
                              permission.label + ' – ' + role.name
                            "
                            (change)="flip(role.id, permission.id)"
                          />
                          @if (isNew(role, permission.id)) {
                            <span class="new-mark">{{ t()('accessNew') }}</span>
                          }
                        </label>
                      </td>
                    }
                  </tr>
                }
              </tbody>
            }
          </table>
        </erp-table-scroll>
      </section>
      <section
        erpListPanel
        headingId="access-roles-title"
        [showTitle]="false"
        aria-labelledby="access-roles-title"
        [title]="t()('accessRoleList')"
      >
        <erp-record-list
          listId="admin.roles"
          [caption]="t()('accessRoleList')"
          [hideCaption]="true"
          [rows]="roles()"
          key="id"
        >
          <ng-template
            [erpCellOf]="roles()"
            [sortValue]="(role) => role.name"
            erpCell="accessRoleName"
            [label]="t()('accessRoleName')"
            let-role
          >
            @if (renaming() === role.id) {
              <input
                hlmInput
                class="rename"
                maxlength="60"
                [attr.aria-label]="t()('accessRoleName')"
                [formControl]="renameControl"
                (keydown.enter)="rename(role)"
              />
            } @else {
              {{ role.name }}
            }
          </ng-template>
          <ng-template
            [erpCellOf]="roles()"
            [sortValue]="(role) => t()(kind(role))"
            erpCell="accessRoleKind"
            [label]="t()('accessRoleKind')"
            let-role
            ><erp-status-label [tone]="role.modified ? 'warning' : 'neutral'">{{
              t()(kind(role))
            }}</erp-status-label></ng-template
          >
          <ng-template
            [erpCellOf]="roles()"
            [sortValue]="
              (role) => (draft().get(role.id) ?? role.permissions).length
            "
            erpCell="accessPermissionCount"
            [label]="t()('accessPermissionCount')"
            let-role
            numeric
            >{{
              (draft().get(role.id) ?? role.permissions).length
            }}</ng-template
          >
          <ng-template
            [erpCellOf]="roles()"
            erpCell="accessManage"
            [label]="t()('accessManage')"
            let-role
            hiddenLabel
            ><span class="actions">
              @if (renaming() === role.id) {
                <button
                  hlmBtn
                  size="sm"
                  type="button"
                  [disabled]="saving()"
                  (click)="rename(role)"
                >
                  <erp-action-icon action="save" />
                  {{ t()('accessSave') }}
                </button>
                <button
                  hlmBtn
                  size="sm"
                  variant="outline"
                  type="button"
                  (click)="renaming.set(null)"
                >
                  <erp-action-icon action="cancel" />
                  {{ t()('accessCancel') }}
                </button>
              } @else if (deleting() === role.id) {
                <span>{{ t()('accessConfirmDeleteRole') }}</span>
                <button
                  hlmBtn
                  size="sm"
                  variant="destructive"
                  type="button"
                  [disabled]="saving()"
                  (click)="remove(role)"
                >
                  <erp-action-icon action="delete" />
                  {{ t()('accessDelete') }}
                </button>
                <button
                  hlmBtn
                  size="sm"
                  variant="outline"
                  type="button"
                  (click)="deleting.set(null)"
                >
                  <erp-action-icon action="cancel" />
                  {{ t()('accessCancel') }}
                </button>
              } @else {
                <button
                  hlmBtn
                  size="sm"
                  variant="outline"
                  type="button"
                  [attr.aria-label]="t()('accessRename') + ' ' + role.name"
                  (click)="startRename(role)"
                >
                  <erp-action-icon action="edit" />
                  {{ t()('accessRename') }}
                </button>
                @if (!role.predefined) {
                  <button
                    hlmBtn
                    size="sm"
                    variant="outline"
                    type="button"
                    [attr.aria-label]="t()('accessDelete') + ' ' + role.name"
                    (click)="deleting.set(role.id)"
                  >
                    <erp-action-icon action="delete" />
                    {{ t()('accessDelete') }}
                  </button>
                }
              }
            </span></ng-template
          >
        </erp-record-list>
        @if (roleNotice(); as note) {
          <erp-feedback [tone]="note.tone" [message]="note.text" />
        }
      </section>
      <section
        erpListPanel
        headingId="access-new-role-title"
        aria-labelledby="access-new-role-title"
        [title]="t()('accessNewRole')"
      >
        <form class="filter-bar" [formGroup]="newRole" (ngSubmit)="create()">
          <div>
            <label hlmLabel for="access-role-name">{{
              t()('accessRoleName')
            }}</label>
            <input
              hlmInput
              id="access-role-name"
              formControlName="name"
              maxlength="60"
              required
            />
          </div>
          <div>
            <label hlmLabel for="access-role-copy">{{
              t()('accessCopyFrom')
            }}</label>
            <hlm-native-select
              selectId="access-role-copy"
              class="block max-w-full"
              formControlName="from"
            >
              <option hlmNativeSelectOption value="">
                {{ t()('accessCopyNone') }}
              </option>
              @for (role of roles(); track role.id) {
                <option hlmNativeSelectOption [value]="role.id">
                  {{ role.name }}
                </option>
              }
            </hlm-native-select>
          </div>
          <div class="actions">
            <button hlmBtn type="submit" [disabled]="saving()">
              <erp-action-icon action="create" />
              {{ t()('accessCreateRole') }}
            </button>
          </div>
        </form>
        @if (createNotice(); as note) {
          <erp-feedback [tone]="note.tone" [message]="note.text" />
        }
      </section>
    }
  `,
  styles: [
    ADMINISTRATION_DETAILS_STYLE,
    `
      :host {
        display: grid;
        gap: var(--content-gap);
      }
      .save-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
        position: sticky;
        top: 0;
        z-index: 2;
        padding: var(--space-2) var(--space-3);
        border: 1px solid var(--edge);
        border-radius: var(--radius);
        background: var(--surface);
      }
      .matrix th[scope='row'] {
        position: sticky;
        inset-inline-start: 0;
        z-index: 1;
        background: var(--surface);
        font-weight: normal;
        min-inline-size: min(14rem, 40vw);
        white-space: normal;
        overflow-wrap: anywhere;
      }
      .matrix thead th:first-child {
        position: sticky;
        inset-inline-start: 0;
        z-index: 1;
        background: var(--nav);
      }
      .matrix .role {
        text-align: center;
        white-space: nowrap;
      }
      .matrix .role small {
        display: block;
        font-weight: normal;
      }
      .changed {
        color: var(--warning);
      }
      .matrix .area th {
        background: var(--nav);
        font-weight: 600;
      }
      .cell {
        text-align: center;
      }
      .cell label {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        margin: 0;
        padding: var(--space-1);
        cursor: pointer;
      }
      .cell input {
        inline-size: 1.1rem;
        block-size: 1.1rem;
        min-block-size: 0;
        margin: 0;
      }
      .matrix :is(th, td) {
        block-size: auto;
        padding-block: var(--space-1);
      }
      .matrix tr:focus-within {
        background: var(--accent-soft);
      }
      .new-mark {
        display: inline-block;
        padding: 0 var(--space-1);
        border-radius: var(--radius);
        background: var(--accent-soft);
        color: var(--accent);
        font-size: 0.75rem;
        font-weight: 600;
      }
      .new-hint {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
        margin: 0;
      }
      .rename {
        min-inline-size: 10rem;
      }
      .actions {
        align-items: center;
      }
    `,
  ],
})
export class AdministrationRoles {
  private readonly api = inject(ArticleApi);
  readonly t = inject(Preferences).t;
  readonly context = accessContext();
  private lifetime = new AbortController();

  readonly areas = signal<AccessArea[] | null>(null);
  protected readonly matrixOrder = new TableSort();
  protected readonly sortedAreas = computed(() =>
    this.areas()?.map((area) => ({
      ...area,
      permissions: this.matrixOrder.rows(area.permissions, (permission, key) =>
        key === 'permission'
          ? permission.label
          : Number(this.has(key, permission.id)),
      ),
    })),
  );
  readonly roles = signal<AccessRole[]>([]);
  readonly seconds = signal<number | null>(null);
  readonly loadError = signal<string | null>(null);
  /** Unsaved permission sets by role. */
  readonly draft = signal(new Map<string, readonly string[]>());
  readonly saving = signal(false);
  readonly notice = signal<Notice | null>(null);
  readonly roleNotice = signal<Notice | null>(null);
  readonly createNotice = signal<Notice | null>(null);
  readonly renaming = signal<string | null>(null);
  readonly deleting = signal<string | null>(null);
  readonly renameControl = new FormControl('', { nonNullable: true });
  readonly newRole = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    from: new FormControl('', { nonNullable: true }),
  });

  readonly dirty = computed(() =>
    this.roles().filter((role) => {
      const draft = this.draft().get(role.id);
      return draft && !same(draft, role.permissions);
    }),
  );
  readonly dirtyIds = computed(
    () => new Set(this.dirty().map((role) => role.id)),
  );
  readonly changesDefault = computed(() =>
    this.dirty().some((role) => role.predefined && !role.modified),
  );
  readonly dirtyNames = computed(() =>
    this.dirty()
      .map((role) => role.name)
      .join(', '),
  );
  readonly anyNew = computed(() =>
    this.roles().some((role) => role.newPermissions.length),
  );

  constructor() {
    effect(() => {
      const context = this.context();
      untracked(() => void this.load(context.granted));
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  private request(): AccessCall {
    return {
      headers: this.api.requestHeaders(),
      signal: this.lifetime.signal,
    };
  }

  private async load(granted: boolean) {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    this.areas.set(null);
    this.loadError.set(null);
    this.draft.set(new Map());
    this.notice.set(null);
    if (!granted) return;
    const request = this.request();
    const [areas, roles] = await Promise.all([
      readAccessPermissions(request),
      readAccessRoles(request),
    ]);
    if (request.signal.aborted) return;
    if (areas.kind !== 'ok' || roles.kind !== 'ok') {
      const failed = (areas.kind !== 'ok' ? areas : roles) as AccessFailure;
      this.loadError.set(this.failure(failed));
      return;
    }
    this.roles.set(roles.value);
    this.seconds.set(areas.value.seconds);
    this.areas.set(areas.value.areas);
  }

  private failure(result: AccessFailure) {
    return result.kind === 'lockout'
      ? result.detail
      : this.t()(failureText[result.kind]);
  }

  private effectText() {
    const seconds = this.seconds();
    return seconds
      ? this.t()('accessTakesEffect').replace('{seconds}', String(seconds))
      : '';
  }

  private permissions(roleId: string) {
    return (
      this.draft().get(roleId) ??
      this.roles().find((role) => role.id === roleId)?.permissions ??
      []
    );
  }

  has(roleId: string, permission: string) {
    return this.permissions(roleId).includes(permission);
  }

  isNew(role: AccessRole, permission: string) {
    return role.newPermissions.includes(permission);
  }

  kind(role: AccessRole): Message {
    if (!role.predefined) return 'accessRoleOwn';
    return role.modified ? 'accessRoleChanged' : 'accessRolePredefined';
  }

  flip(roleId: string, permission: string) {
    this.notice.set(null);
    const current = this.permissions(roleId);
    const next = current.includes(permission)
      ? current.filter((id) => id !== permission)
      : [...current, permission];
    this.draft.update((draft) => new Map(draft).set(roleId, next));
  }

  discard() {
    this.draft.set(new Map());
    this.notice.set(null);
  }

  private updateRole(role: AccessRole) {
    this.roles.update((roles) =>
      roles.map((row) => (row.id === role.id ? role : row)),
    );
  }

  private ownRolesChanged(roleIds: readonly string[]) {
    // The signed-in administrator may hold one of the changed roles.
    if (roleIds.length) reloadLater(this.api, this.seconds());
  }

  async save() {
    const changes = this.dirty();
    if (!changes.length) return;
    this.saving.set(true);
    this.notice.set(null);
    const saved: string[] = [];
    for (const role of changes) {
      const result = await changeAccessRole(
        role.id,
        { name: role.name, permissions: [...this.permissions(role.id)] },
        this.request(),
      );
      if (result.kind !== 'ok') {
        this.saving.set(false);
        this.notice.set({
          tone: 'error',
          text: `${role.name}: ${this.failure(result)}`,
        });
        this.ownRolesChanged(saved);
        return;
      }
      saved.push(role.id);
      this.updateRole(result.value);
      this.draft.update((draft) => {
        const next = new Map(draft);
        next.delete(role.id);
        return next;
      });
    }
    this.saving.set(false);
    this.notice.set({
      tone: 'success',
      text: `${this.t()('accessRolesSaved')} ${this.effectText()}`,
    });
    this.ownRolesChanged(saved);
  }

  startRename(role: AccessRole) {
    this.deleting.set(null);
    this.roleNotice.set(null);
    this.renameControl.setValue(role.name);
    this.renaming.set(role.id);
  }

  async rename(role: AccessRole) {
    const name = this.renameControl.value.trim();
    if (!name || name.length > 60) {
      this.roleNotice.set({ tone: 'error', text: this.t()('accessInvalid') });
      return;
    }
    this.saving.set(true);
    const result = await changeAccessRole(
      role.id,
      { name, permissions: [...role.permissions] },
      this.request(),
    );
    this.saving.set(false);
    if (result.kind !== 'ok') {
      this.roleNotice.set({
        tone: 'error',
        text:
          result.kind === 'conflict'
            ? this.t()('accessRoleNameTaken')
            : this.failure(result),
      });
      return;
    }
    this.renaming.set(null);
    this.updateRole(result.value);
    this.roleNotice.set({
      tone: 'success',
      text: `${this.t()('accessRoleSaved')} ${this.effectText()}`,
    });
  }

  async remove(role: AccessRole) {
    this.saving.set(true);
    const result = await deleteAccessRole(role.id, this.request());
    this.saving.set(false);
    this.deleting.set(null);
    if (result.kind !== 'ok') {
      this.roleNotice.set({
        tone: 'error',
        text:
          result.kind === 'conflict'
            ? this.t()('accessRoleInUse')
            : this.failure(result),
      });
      return;
    }
    this.roles.update((roles) => roles.filter((row) => row.id !== role.id));
    this.roleNotice.set({
      tone: 'success',
      text: this.t()('accessRoleDeleted').replace('{name}', role.name),
    });
  }

  async create() {
    this.createNotice.set(null);
    const { name, from } = this.newRole.getRawValue();
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 60) {
      this.createNotice.set({ tone: 'error', text: this.t()('accessInvalid') });
      return;
    }
    const permissions = from ? [...this.permissions(from)] : [];
    this.saving.set(true);
    const result = await createAccessRole(
      { name: trimmed, permissions },
      this.request(),
    );
    this.saving.set(false);
    if (result.kind !== 'ok') {
      this.createNotice.set({
        tone: 'error',
        text:
          result.kind === 'conflict'
            ? this.t()('accessRoleNameTaken')
            : this.failure(result),
      });
      return;
    }
    this.roles.update((roles) => [...roles, result.value]);
    this.newRole.reset();
    this.createNotice.set({
      tone: 'success',
      text: `${this.t()('accessRoleCreated').replace('{name}', result.value.name)} ${this.effectText()}`,
    });
  }
}

function same(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && left.every((id) => right.includes(id));
}
