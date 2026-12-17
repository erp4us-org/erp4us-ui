import { ActionIcon } from './action-icon';
import { Component, computed, inject, signal } from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  ServiceReleases,
  type OperationOutcome,
  type ReleasePreview,
} from './service-releases-api';
import { formatInstant } from './values';

type Flow =
  | { step: 'idle'; outcome: OperationOutcome | null; release?: string }
  | { step: 'checking' }
  | { step: 'confirm'; preview: ReleasePreview }
  | { step: 'running'; release: string };

const OUTCOMES: Partial<Record<OperationOutcome, Message>> = {
  updated: 'relOutcomeUpdated',
  rolled_back: 'relOutcomeRolledBack',
  recovery_required: 'relOutcomeRecovery',
  insufficient_space: 'relOutcomeSpace',
  host_unavailable: 'relHostAgent',
  state_changed: 'svcOutcomeStateChanged',
  preview_gone: 'svcOutcomePreviewGone',
  no_change: 'svcOutcomeNoChange',
  denied: 'svcOutcomeDenied',
  failed: 'svcOutcomeFailed',
};

// Administration → System: update the whole installation to the newer
// release the host agent found (erp4us#736). Preview, explicit confirmation,
// then the agent backs up, updates and checks health; on failure it returns
// the installation itself. The history shows progress and the result.
@Component({
  selector: 'erp-release-update',
  imports: [ActionIcon, HlmButtonImports],
  template: `
    @if (view(); as current) {
      <section class="card grid gap-2" aria-labelledby="release-update-heading">
        <h2 class="m-0" id="release-update-heading">{{ t()('relTitle') }}</h2>
        @if (current.kind === 'host') {
          <p>{{ t()('relHostAgent') }}</p>
        } @else {
          @if (current.available; as newer) {
            <p>
              {{
                t()('relAvailable')
                  .replace('{to}', newer)
                  .replace('{from}', current.release ?? '—')
              }}
            </p>
            @if (current.notes.length) {
              <details>
                <summary class="cursor-pointer font-medium">
                  {{ t()('relWhatsNew') }}
                </summary>
                @for (note of current.notes; track note.release) {
                  <p class="note-release">{{ note.release }}</p>
                  <ul>
                    @for (change of note.changes; track $index) {
                      <li>{{ change.text }}</li>
                    }
                  </ul>
                }
              </details>
            }
            @if (canUpdate()) {
              @switch (flow().step) {
                @case ('confirm') {
                  @if (preview(); as plan) {
                    <div class="plan" role="group" aria-labelledby="rel-plan">
                      <p id="rel-plan">
                        {{
                          t()('relPlan')
                            .replace('{from}', plan.from ?? '—')
                            .replace('{to}', plan.release)
                        }}
                      </p>
                      <ul>
                        <li>
                          {{
                            plan.images.length
                              ? t()('relImages').replace(
                                  '{images}',
                                  plan.images.join(', ')
                                )
                              : t()('relNoImages')
                          }}
                        </li>
                        <li>
                          {{
                            t()(
                              plan.configurationChanged
                                ? 'relConfiguration'
                                : 'relNoConfiguration'
                            )
                          }}
                        </li>
                        @if (plan.erpctlChanged) {
                          <li>{{ t()('relErpctl') }}</li>
                        }
                      </ul>
                      <div class="actions">
                        <button hlmBtn type="button" (click)="confirm()">
                          <erp-action-icon action="confirm" />
                          {{ t()('relConfirm') }}
                        </button>
                        <button
                          hlmBtn
                          variant="outline"
                          type="button"
                          (click)="cancel()"
                        >
                          <erp-action-icon action="cancel" />
                          {{ t()('relCancel') }}
                        </button>
                      </div>
                    </div>
                  }
                }
                @case ('running') {
                  <p role="status">{{ t()('relRunning') }}</p>
                }
                @case ('checking') {
                  <p role="status">{{ t()('relChecking') }}</p>
                }
                @default {
                  <div class="actions">
                    <button hlmBtn type="button" (click)="check(newer)">
                      <erp-action-icon action="review" />
                      {{ t()('relUpdate').replace('{release}', newer) }}
                    </button>
                  </div>
                }
              }
            }
          } @else if (current.release; as installed) {
            <p>{{ t()('relCurrent').replace('{release}', installed) }}</p>
          }
          @if (outcome(); as result) {
            <p role="status" [class.error]="result.error">{{ result.text }}</p>
          }
          @if (current.history.length) {
            <h3>{{ t()('relHistory') }}</h3>
            <ul>
              @for (entry of current.history; track entry.at) {
                <li>
                  <time [attr.datetime]="entry.iso">{{ entry.when }}</time> ·
                  {{ entry.change }} · {{ entry.result }}
                </li>
              }
            </ul>
          }
        }
      </section>
    }
  `,
  styles: `
    section {
      grid-template-columns: minmax(0, 1fr);
    }
    @media (max-width: 760px) {
      summary {
        min-block-size: 44px;
        align-content: center;
      }
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .note-release {
      margin: var(--space-2) 0 0;
      font-weight: 600;
    }
    ul {
      margin-block: var(--space-1);
      padding-inline-start: var(--space-4);
    }
    .plan {
      display: grid;
      gap: var(--space-2);
    }
    .error {
      color: var(--error);
    }
  `,
})
export class ReleaseUpdate {
  private readonly releases = inject(ServiceReleases);
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly canUpdate = this.releases.canUpdate;
  protected readonly flow = signal<Flow>({ step: 'idle', outcome: null });
  protected readonly preview = computed(() => {
    const flow = this.flow();
    return flow.step === 'confirm' ? flow.preview : null;
  });
  protected readonly view = computed(() => {
    const state = this.releases.state();
    // Without the update grant a host problem is not this reader's task.
    if (state.kind === 'host_unavailable')
      return this.canUpdate() ? ({ kind: 'host' } as const) : null;
    if (state.kind !== 'observed') return null;
    const t = this.t();
    const actor = this.api.actorId();
    const known = {
      updated: 'svcOutcomeUpdated',
      rolled_back: 'svcOutcomeRolledBack',
      recovery_required: 'svcOutcomeRecovery',
    } as const;
    const history = state.history
      .filter((entry) => entry.operation === 'release_update')
      .slice(0, 5)
      .map((entry) => {
        const iso = new Date(entry.at).toISOString();
        const label = known[entry.outcome as keyof typeof known];
        return {
          at: entry.at,
          iso,
          when: formatInstant(this.preferences.locale(), iso),
          change: `${t('relOpUpdate')}${entry.actorId === actor ? ` · ${t('svcByYou')}` : ''}`,
          result: label ? t(label) : entry.outcome,
        };
      });
    // Notes of the releases newer than the installed one.
    const notes = state.whatsNew.filter(
      (note) => note.release !== state.release && note.changes.length,
    );
    return {
      kind: 'observed' as const,
      release: state.release,
      available: state.availableRelease,
      notes,
      history,
    };
  });
  protected readonly outcome = computed(() => {
    const flow = this.flow();
    if (flow.step !== 'idle' || !flow.outcome) return null;
    const key = OUTCOMES[flow.outcome] ?? 'svcOutcomeFailed';
    return {
      text: this.t()(key).replace('{release}', flow.release ?? ''),
      error: flow.outcome !== 'updated' && flow.outcome !== 'no_change',
    };
  });

  protected async check(release: string) {
    this.flow.set({ step: 'checking' });
    const preview = await this.releases.previewRelease(release);
    this.flow.set(
      typeof preview === 'string'
        ? { step: 'idle', outcome: preview }
        : { step: 'confirm', preview },
    );
  }

  protected async confirm() {
    const preview = this.preview();
    if (!preview) return;
    if (Date.now() > preview.expiresAt) {
      this.flow.set({ step: 'idle', outcome: 'preview_gone' });
      return;
    }
    this.flow.set({ step: 'running', release: preview.release });
    const outcome = await this.releases.executeRelease(preview);
    this.flow.set({ step: 'idle', outcome, release: preview.release });
  }

  protected cancel() {
    this.flow.set({ step: 'idle', outcome: null });
  }
}
