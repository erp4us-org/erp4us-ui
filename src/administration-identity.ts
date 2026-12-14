import { Component, computed, inject } from '@angular/core';
import {
  formatCount,
  ADMINISTRATION_DETAILS_STYLE,
} from './administration-format';
import { AdministrationDirectory } from './administration-directory';
import { AdministrationGaps, OWNER_GAPS } from './administration-gaps';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { TableScroll } from './table-scroll';
import { ListPanel, StatusLabel } from './ui';
import {
  workspaceModelPolicyWriteGrant,
  workspaceModelsGrant,
} from './workspace-models-api';

interface AdministrativePermission {
  readonly permission: string;
  readonly capability: Message;
  readonly scoped: boolean;
}

// Permissions the existing owner APIs check for administration reads and writes.
const ADMINISTRATIVE_PERMISSIONS: readonly AdministrativePermission[] = [
  {
    permission: 'platform.health.read',
    capability: 'adminCapabilityHealth',
    scoped: false,
  },
  {
    permission: 'platform.runtime.read',
    capability: 'adminCapabilityRuntime',
    scoped: false,
  },
  {
    permission: 'platform.logs.read',
    capability: 'adminCapabilityLogs',
    scoped: false,
  },
  {
    permission: 'platform.service.restart',
    capability: 'adminCapabilityRestart',
    scoped: false,
  },
  {
    permission: workspaceModelsGrant,
    capability: 'adminCapabilityModels',
    scoped: true,
  },
  {
    permission: workspaceModelPolicyWriteGrant,
    capability: 'adminCapabilityModelPolicy',
    scoped: true,
  },
];

@Component({
  selector: 'erp-administration-users',
  imports: [
    AdministrationDirectory,
    AdministrationGaps,
    ListPanel,
    StatusLabel,
    TableScroll,
  ],
  template: `
    <section class="card" aria-labelledby="account-title">
      <h2 id="account-title">{{ t()('adminSignedInAccount') }}</h2>
      <dl class="entity-details">
        <dt>{{ t()('adminAccountName') }}</dt>
        <dd>{{ api.displayName() ?? t()('adminAccountUnnamed') }}</dd>
        <dt>{{ t()('adminAccountReference') }}</dt>
        <dd [class.technical]="api.actorId()">
          {{ api.actorId() ?? t()('adminNotProvided') }}
        </dd>
        <dt>{{ t()('adminAccountScopes') }}</dt>
        <dd>{{ count(api.grants().length) }}</dd>
      </dl>
    </section>
    <erp-administration-directory kind="users" />
    <section
      erpListPanel
      headingId="permissions-title"
      [title]="t()('adminPermissions')"
    >
      <p>{{ t()('adminPermissionsIntro') }}</p>
      <erp-table-scroll labelledBy="permissions-title">
        <table class="workspace-table" aria-labelledby="permissions-title">
          <thead>
            <tr>
              <th scope="col">{{ t()('adminCapability') }}</th>
              <th scope="col">{{ t()('adminPermission') }}</th>
              <th scope="col">{{ t()('adminPermissionScope') }}</th>
              <th scope="col">{{ t()('adminPermissionState') }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of permissions(); track row.permission) {
              <tr>
                <th scope="row">{{ t()(row.capability) }}</th>
                <td class="technical">{{ row.permission }}</td>
                <td>
                  {{
                    t()(
                      row.scoped ? 'adminScopeSelected' : 'adminScopePlatform'
                    )
                  }}
                </td>
                <td>
                  <erp-status-label
                    [tone]="row.granted ? 'success' : 'neutral'"
                    >{{
                      t()(row.granted ? 'adminGranted' : 'adminNotGranted')
                    }}</erp-status-label
                  >
                </td>
              </tr>
            }
          </tbody>
        </table>
      </erp-table-scroll>
    </section>
    <erp-administration-gaps headingId="users-gaps-title" [gaps]="gaps" />
  `,
  styles: [
    ADMINISTRATION_DETAILS_STYLE,
    `
      :host {
        display: grid;
        gap: var(--content-gap);
      }
    `,
  ],
})
export class AdministrationUsers {
  readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  readonly gaps = OWNER_GAPS.users;
  readonly permissions = computed(() => {
    const platform = this.api.platformPermissions();
    const scoped = this.api.grant()?.permissions ?? [];
    const known = ADMINISTRATIVE_PERMISSIONS.map((row) => ({
      ...row,
      granted: (row.scoped ? scoped : platform).includes(row.permission),
    }));
    // Other verified platform permissions remain visible verbatim.
    const other = platform
      .filter(
        (permission) =>
          !ADMINISTRATIVE_PERMISSIONS.some(
            (row) => row.permission === permission,
          ),
      )
      .map((permission) => ({
        permission,
        capability: 'adminCapabilityOther' as Message,
        scoped: false,
        granted: true,
      }));
    return [...known, ...other];
  });

  count(value: number) {
    return formatCount(this.preferences.locale(), value);
  }
}

@Component({
  selector: 'erp-administration-organizations',
  imports: [
    AdministrationDirectory,
    AdministrationGaps,
    ListPanel,
    StatusLabel,
    TableScroll,
  ],
  template: `
    <section
      erpListPanel
      headingId="organizations-title"
      [title]="t()('adminVerifiedScopes')"
    >
      <p>{{ t()('adminVerifiedScopesIntro') }}</p>
      @if (scopes().length) {
        <erp-table-scroll labelledBy="organizations-title">
          <table class="workspace-table" aria-labelledby="organizations-title">
            <thead>
              <tr>
                <th scope="col">{{ t()('selectScope') }}</th>
                <th scope="col">{{ t()('adminScopePermissions') }}</th>
                <th scope="col">{{ t()('adminScopeState') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (scope of scopes(); track scope.key) {
                <tr>
                  <th scope="row">{{ scope.label }}</th>
                  <td>
                    <details>
                      <summary>
                        {{ count(scope.permissions.length) }}
                        {{ t()('adminPermissionCount') }}
                      </summary>
                      <ul class="technical">
                        @for (
                          permission of scope.permissions;
                          track permission
                        ) {
                          <li>{{ permission }}</li>
                        }
                      </ul>
                    </details>
                  </td>
                  <td>
                    @if (scope.selected) {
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
        <details class="record-provenance">
          <summary>{{ t()('adminScopeIds') }}</summary>
          <dl class="entity-details">
            @for (scope of scopes(); track scope.key) {
              <dt>{{ scope.label }}</dt>
              <dd class="technical">
                {{ scope.tenantId }} / {{ scope.organizationId }}
              </dd>
            }
          </dl>
        </details>
      } @else {
        <p>{{ t()('adminNoScopes') }}</p>
      }
    </section>
    <erp-administration-directory kind="organizations" />
    <erp-administration-gaps
      headingId="organizations-gaps-title"
      [gaps]="gaps"
    />
  `,
  styles: [
    ADMINISTRATION_DETAILS_STYLE,
    `
      :host {
        display: grid;
        gap: var(--content-gap);
      }
      details ul {
        margin-block: var(--space-2) 0;
        padding-inline-start: var(--space-4);
      }
    `,
  ],
})
export class AdministrationOrganizations {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  readonly gaps = OWNER_GAPS.organizations;
  readonly scopes = computed(() => {
    const selected = this.api.selectedIndex();
    return this.api.grants().map((grant, index) => ({
      key: `${grant.tenant_id}/${grant.organization_id}`,
      // Same display-only label as the header scope selector.
      label: this.api.scopeLabel(grant),
      tenantId: grant.tenant_id,
      organizationId: grant.organization_id,
      permissions: [...grant.permissions].sort(),
      selected: index === selected,
    }));
  });

  count(value: number) {
    return formatCount(this.preferences.locale(), value);
  }
}
