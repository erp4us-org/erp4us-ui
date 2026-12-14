import { Component, inject, input } from '@angular/core';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { StatusLabel } from './ui';

export interface OwnerRequirement {
  readonly label: string;
  readonly href: string;
}
export interface OwnerGap {
  readonly capability: Message;
  readonly detail: Message;
  readonly requirements: readonly OwnerRequirement[];
}

const central = (issue: number): OwnerRequirement => ({
  label: `erp4us #${issue}`,
  href: `https://github.com/erp4us-org/erp4us/issues/${issue}`,
});
const platform = (issue: number): OwnerRequirement => ({
  label: `Platform #${issue}`,
  href: `https://github.com/erp4us-org/erp4us-platform/issues/${issue}`,
});

// Keep in sync with docs/administration-backend-gaps.md.
export const OWNER_GAPS = {
  users: [
    {
      capability: 'adminGapUserDirectory',
      detail: 'adminGapUserDirectoryDetail',
      requirements: [central(389)],
    },
    {
      capability: 'adminGapImpersonation',
      detail: 'adminGapImpersonationDetail',
      requirements: [central(389)],
    },
    {
      capability: 'adminGapServiceAccounts',
      detail: 'adminGapServiceAccountsDetail',
      requirements: [central(390)],
    },
  ],
  organizations: [
    {
      capability: 'adminGapOrganizations',
      detail: 'adminGapOrganizationsDetail',
      requirements: [central(191), central(389)],
    },
  ],
  services: [
    {
      capability: 'adminGapRuntimeInventory',
      detail: 'adminGapRuntimeInventoryDetail',
      requirements: [central(122), central(154), central(617), platform(243)],
    },
  ],
  models: [
    {
      capability: 'adminGapModelTelemetry',
      detail: 'adminGapModelTelemetryDetail',
      requirements: [central(191), platform(81)],
    },
  ],
  mongodb: [
    {
      capability: 'adminGapMongo',
      detail: 'adminGapMongoDetail',
      requirements: [central(391)],
    },
  ],
  messaging: [
    {
      capability: 'adminGapNats',
      detail: 'adminGapNatsDetail',
      requirements: [central(392)],
    },
  ],
  interfaces: [
    {
      capability: 'adminGapObserver',
      detail: 'adminGapObserverDetail',
      requirements: [central(191)],
    },
    {
      capability: 'adminGapServiceAccounts',
      detail: 'adminGapServiceAccountsDetail',
      requirements: [central(390)],
    },
    {
      capability: 'adminGapCatalog',
      detail: 'adminGapCatalogDetail',
      requirements: [central(191)],
    },
  ],
  logs: [
    {
      capability: 'adminGapLogHistory',
      detail: 'adminGapLogHistoryDetail',
      requirements: [central(122), central(191)],
    },
  ],
  maintenance: [
    {
      capability: 'adminGapUpdates',
      detail: 'adminGapUpdatesDetail',
      requirements: [central(154), platform(74)],
    },
    {
      capability: 'adminGapBackup',
      detail: 'adminGapBackupDetail',
      requirements: [central(154)],
    },
  ],
} as const satisfies Record<string, readonly OwnerGap[]>;

@Component({
  selector: 'erp-administration-gaps',
  imports: [StatusLabel],
  template: `
    <section class="card" [attr.aria-labelledby]="headingId()">
      <h2 [id]="headingId()">{{ t()('adminGapsTitle') }}</h2>
      <p>{{ t()('adminGapsIntro') }}</p>
      <ul class="gaps">
        @for (gap of gaps(); track gap.capability) {
          <li>
            <div class="gap-heading">
              <h3>{{ t()(gap.capability) }}</h3>
              <erp-status-label>{{ t()('adminUnavailable') }}</erp-status-label>
            </div>
            <p>{{ t()(gap.detail) }}</p>
            <p class="requirements">
              {{ t()('adminOwnerRequirement') }}:
              @for (requirement of gap.requirements; track requirement.href) {
                <a [href]="requirement.href">{{ requirement.label }}</a>
              }
            </p>
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    .gaps {
      display: grid;
      gap: var(--section-gap);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      border-block-start: var(--border-width) solid var(--edge);
      padding-block-start: var(--section-gap);
    }
    .gap-heading {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    h3,
    p {
      margin: 0;
    }
    p + p {
      margin-block-start: var(--space-1);
    }
    .requirements {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      color: var(--muted);
    }
  `,
})
export class AdministrationGaps {
  readonly headingId = input.required<string>();
  readonly gaps = input.required<readonly OwnerGap[]>();
  readonly t = inject(Preferences).t;
}
