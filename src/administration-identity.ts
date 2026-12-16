import { Component, computed, inject } from '@angular/core';
import {
  formatCount,
  ADMINISTRATION_DETAILS_STYLE,
} from './administration-format';
import { AdministrationDirectory } from './administration-directory';
import { ArticleApi } from './article-api';
import { Preferences } from './preferences';
import { TableScroll } from './table-scroll';
import { ListPanel, StatusLabel } from './ui';

@Component({
  selector: 'erp-administration-organizations',
  imports: [AdministrationDirectory, ListPanel, StatusLabel, TableScroll],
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
                        {{
                          t()(
                            scope.permissions.length === 1
                              ? 'permissionCountOne'
                              : 'adminPermissionCount'
                          )
                        }}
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
