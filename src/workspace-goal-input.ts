import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { HlmButton } from '@spartan-ng/helm/button';
import {
  NavigationEnd,
  NavigationStart,
  Router,
  RouterLink,
} from '@angular/router';
import {
  LucideArrowLeft,
  LucideBuilding,
  LucideCornerDownLeft,
  LucideFileText,
  LucideFilter,
  LucideListChecks,
  LucidePackage,
  LucidePaperclip,
  LucideRotateCcw,
  LucideSearch,
  LucideSend,
  LucideSparkles,
  LucideTrash2,
  LucideX,
} from '@lucide/angular';
import { filter, map, startWith } from 'rxjs';
import { ArticleApi } from './article-api';
import { type CatalogArticle, readArticleCatalog } from './article-catalog-api';
import { lifecycleLabels } from './article-pim';
import { bomExplorerRoute } from './bom-explorer-api';
import {
  listPartners,
  partnerSearchQuery,
  partnersRoute,
  type PartnerReference,
} from './partner-api';
import { SearchCenter } from './search-center';
import { exactArticleName } from './article-query';
import { ArticleSearchEvidence } from './article-search-evidence';
import { BrowserIdentity } from './browser-identity';
import type { Message } from './messages';
import {
  classificationRoute,
  resolveClassification,
  validClassificationName,
  type ClassificationCandidate,
} from './article-classification-api';
import { PageSearch } from './page-search';
import type { ModuleManifest } from './navigation';
import { SearchHabits, searchDestinations } from './search-habits';
import { SearchRanking } from './search-ranking';
import { Preferences } from './preferences';
import { recordLinkScope, recordScopeQuery } from './record-links';
import {
  readRecordHits,
  recordNumberQuery,
  recordNumberTitles,
  type RecordHit,
} from './record-number-search';
import { quotationGrants } from './sales-quotation-api';
import { stockThresholdRoute } from './stock-threshold-api';
import { importAccept, importGrants } from './master-data-import-api';
import { WorkspaceAssistant } from './workspace-assistant';
import { WorkspaceAttentionFeed } from './workspace-attention';
import { WorkspaceRecords } from './workspace-records';
import {
  deliveredUnitRead,
  deliveredUnitsRoute,
  readDeliveredUnits,
  serialSearchTerm,
} from './delivered-unit-api';
import { validAssistantQuestion } from './workspace-assistant-api';
import {
  missingWorkspaceField,
  parseWorkspaceGoal,
  type WorkspaceGoal,
} from './workspace-goal';
import type { MissingWorkspaceField } from './workspace-goal';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';
import { pilotQuote, pilotRead } from './workspace-intent-api';
import {
  bookmarkSearchTerm,
  catalogSearchTerm,
  extendedSearchRoute,
  parseSearchOptions,
} from './workspace-search-state';

// Only complete a typed command. Business identifiers and quantities must
// come from the user or a scoped owner read, never from a translated example.
const commands = [
  ['article-classes', 'browseArticleClasses'],
  ['compose-class', 'classCompose'],
  ['classified-articles', 'findArticlesByClassification'],
  ['assign-classification', 'assignmentGoal'],
  ['partners', 'partnerGoal'],
  ['sales-orders', 'salesWorkspaceGoal'],
  ['sales-quotations', 'quotationWorkspaceGoal'],
  ['confirmation', 'workspaceGoalConfirmationExample'],
  ['supplier-prices', 'supplierPricesGoal'],
  ['shortages', 'workspaceGoalShortagesExample'],
  ['saved-offers', 'workspaceSavedOffersExample'],
  ['saved-shipment', 'workspaceSavedShipmentExample'],
  ['saved-run', 'workspaceSavedRunExample'],
  ['bom-revision', 'bomGoal'],
  ['bom-explorer', 'bomFindGoal'],
  ['documents', 'documentsGoal'],
  ['kanban', 'kanbanGoal'],
  ['warehouses', 'warehouseGoalExample'],
] as const satisfies readonly (readonly [WorkspaceGoal['kind'], Message])[];

const clarifications = {
  'article-sku': { kind: 'article', message: 'workspaceGoalMissingSku' },
  'article-name': { kind: 'article', message: 'workspaceGoalMissingName' },
  'partner-query': { kind: 'partners', message: 'partnerSearchInvalid' },
  'stock-threshold': {
    kind: 'stock',
    message: 'workspaceGoalMissingThreshold',
  },
  'shipment-selectors': {
    kind: 'saved-shipment',
    message: 'workspaceShipmentSelectors',
  },
  'run-selectors': {
    kind: 'saved-run',
    message: 'workspaceRunSelectors',
  },
} as const satisfies Record<
  MissingWorkspaceField,
  {
    kind: WorkspaceGoal['kind'];
    message: Message;
  }
>;
type Clarification = (typeof clarifications)[MissingWorkspaceField];
interface SearchItem {
  index: number;
  kind:
    | 'page'
    | 'article'
    | 'partner'
    | 'record'
    | 'action'
    | 'ask'
    | 'task'
    | 'keyword';
  title: string;
  detail?: string;
  article?: CatalogArticle;
  partner?: PartnerReference;
  route?: unknown[];
  query?: Record<string, string>;
}
interface SearchGroup {
  key: string;
  title: string;
  more: boolean;
  items: SearchItem[];
}
interface PreviewLink {
  label: Message;
  route: unknown[];
  query: Record<string, string>;
}
type LiteralResult = Awaited<ReturnType<typeof readArticleCatalog>>;
// Verb-first goals in English and German, plus the German noun-first goals
// ("Lager finden …"), so an invalid goal never becomes a page search.
const goalPrefix =
  /^(?:find|show|browse|compose|assign|record|explain|open|(?:re)?order|which|check supplier confirmation for|prüfe die auftragsbestätigung für|finde|zeige|durchsuche|erfasse|erkläre|bestell(?:e)?|welche|(?:kundenaufträge|angebote|bestellungen|lager|stücklisten|dokumente) finden|kanban-nachschub öffnen)(?:\s|$)/iu;
// A sentence about one Sales order ("The customer no longer wants the rest of
// order SO-00000043") is for the assistant, not a catalog search.
const orderSentence = /^(?=.*\bSO-\d{8}\b)(?:\S+\s+){3,}\S+$/iu;
const accountChange =
  /^(?:add .+ as |grant .+ to |(?:set|change) roles for .+ to |füge .+ als |gib .+ die rolle |ändere die rollen von .+ auf )/iu;

function requestedArticleTerm(text: string) {
  const command = /^([\p{L}\d][\p{L}\d .-]{0,80}) suchen[.!]?$/iu.exec(
    text.trim(),
  );
  if (!command) return null;
  const term = command[1].trim();
  return catalogSearchTerm(/^motoren$/iu.test(term) ? 'motor' : term);
}

@Component({
  selector: 'erp-workspace-goal',
  imports: [
    HlmButton,
    ReactiveFormsModule,
    NgTemplateOutlet,
    RouterLink,
    LucideArrowLeft,
    LucideBuilding,
    LucideCornerDownLeft,
    LucideFileText,
    LucideFilter,
    LucideListChecks,
    LucidePackage,
    LucidePaperclip,
    LucideRotateCcw,
    LucideSearch,
    LucideSend,
    LucideSparkles,
    LucideTrash2,
    LucideX,
    ArticleSearchEvidence,
    WorkspaceAssistant,
  ],
  template: `
    <button
      type="button"
      class="search-trigger"
      [hidden]="onHome()"
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K"
      (click)="openCenter()"
    >
      <svg class="phone-search" lucideSearch aria-hidden="true"></svg>
      <span class="trigger-text">{{ placeholder() }}</span>
      <kbd aria-hidden="true">Ctrl K</kbd>
    </button>
    <dialog
      #center
      class="search-center"
      [class.conversing]="expanded()"
      [attr.aria-label]="t()('shellWorkspaceGoal')"
      (cancel)="$event.preventDefault(); back()"
      (close)="closed()"
      (click)="closeOnBackdrop($event)"
    >
      <div class="center-head">
        @if (canGoBack() && !picker()) {
          <button
            type="button"
            class="icon"
            [attr.aria-label]="t()('searchBack')"
            [title]="t()('searchBack')"
            (click)="back()"
          >
            <svg lucideArrowLeft aria-hidden="true"></svg>
          </button>
        } @else {
          <svg class="lead" lucideSearch aria-hidden="true"></svg>
        }
        @if (expanded()) {
          <span class="chat-title">
            <svg lucideSparkles aria-hidden="true"></svg>
            {{ t()('assistantTitle') }}
          </span>
          @if (assistant()?.hasConversation()) {
            <button
              type="button"
              hlmBtn
              variant="ghost"
              class="clear-chat"
              [attr.aria-label]="t()('assistantClear')"
              [title]="t()('assistantClear')"
              (click)="assistant()?.clear()"
            >
              <svg lucideTrash2 aria-hidden="true"></svg>
              <span>{{ t()('assistantClear') }}</span>
            </button>
          }
        } @else if (pageScoped() && !picker()) {
          <span class="scope-chip" [title]="pageLabel()">
            <span class="scope-label">{{ pageLabel() }}</span>
            <button
              type="button"
              [attr.aria-label]="t()('searchLeaveScope')"
              [title]="t()('searchLeaveScope')"
              (click)="leaveScope()"
            >
              <svg lucideX aria-hidden="true"></svg>
            </button>
          </span>
        }
        @if (picker(); as selection) {
          <form
            role="search"
            class="reference-picker"
            (submit)="
              $event.preventDefault(); selection.search(goalInput.value)
            "
          >
            <input
              #goalInput
              type="text"
              autocomplete="off"
              required
              [placeholder]="t()(selection.label)"
              [attr.aria-label]="t()(selection.label)"
              (input)="selection.reset()"
            />
            <button
              type="submit"
              class="icon"
              [attr.aria-label]="t()('articleSearchSubmit')"
            >
              <svg lucideSearch aria-hidden="true"></svg>
            </button>
          </form>
        } @else if (!expanded()) {
          <form
            role="search"
            [attr.aria-label]="t()('shellWorkspaceGoal')"
            (submit)="$event.preventDefault(); enter()"
          >
            <label class="sr-only" for="workspace-goal">{{
              t()('workspaceGoalLabel')
            }}</label>
            <input
              #goalInput
              id="workspace-goal"
              [formControl]="input"
              [attr.maxlength]="assistantEnabled() ? 600 : 560"
              autocomplete="off"
              enterkeyhint="go"
              role="combobox"
              aria-controls="search-results"
              [attr.aria-expanded]="items().length > 0"
              [attr.aria-activedescendant]="
                active() >= 0 ? 'search-item-' + active() : null
              "
              [placeholder]="
                pageScoped()
                  ? t()('searchPagePlaceholder')
                  : t()('workspaceGoalPlaceholder')
              "
              [readOnly]="busy()"
              [attr.aria-describedby]="
                noticeMessage()
                  ? 'workspace-goal-instructions workspace-goal-notice'
                  : 'workspace-goal-instructions'
              "
              [attr.aria-invalid]="invalidInput() || null"
              (keydown)="navigate($event)"
              (input)="editQuery()"
            />
            <span class="sr-only" id="workspace-goal-instructions">{{
              t()(
                literalSearchEnabled()
                  ? 'articleSearchLiteralHint'
                  : 'catalogQuery'
              )
            }}</span>
          </form>
          <ng-container [ngTemplateOutlet]="attachment" />
        }
        <ng-template #attachment>
          @if (canImport()) {
            <input
              #importFile
              class="sr-only"
              type="file"
              tabindex="-1"
              aria-hidden="true"
              [accept]="importAccept"
              (change)="attach(importFile)"
            />
            <button
              type="button"
              class="icon"
              [title]="t()('assistantImportFile')"
              [disabled]="busy() || assistant()?.working()"
              (click)="importFile.click()"
            >
              <svg lucidePaperclip aria-hidden="true"></svg>
              <span class="sr-only">{{ t()('assistantImportFile') }}</span>
            </button>
          }
        </ng-template>
        <button
          type="button"
          class="icon"
          [title]="t()('shellClose')"
          (click)="closeCenter()"
        >
          <span class="sr-only">{{ t()('shellClose') }}</span><kbd>Esc</kbd>
        </button>
      </div>
      <div class="center-body" [class.with-preview]="hasPreviewResults()">
        @if (
          !picker() && !expanded() && pageScoped() && pageFilters();
          as filters
        ) {
          <form
            class="page-filters"
            [attr.aria-label]="t()('searchFilterPage')"
            (submit)="$event.preventDefault(); applyPage()"
          >
            <ng-container [ngTemplateOutlet]="filters" />
            <div class="actions">
              <button hlmBtn type="submit" [disabled]="busy()">
                <svg lucideFilter aria-hidden="true"></svg>
                {{ t()('applyFilters') }}
              </button>
              <button
                hlmBtn
                variant="outline"
                type="button"
                [disabled]="busy()"
                (click)="clearPage()"
              >
                <svg lucideRotateCcw aria-hidden="true"></svg>
                {{ t()('catalogClear') }}
              </button>
            </div>
          </form>
        }
        <div class="results" id="search-results">
          <p
            id="workspace-goal-notice"
            class="feedback"
            [class.error]="invalidInput()"
            aria-live="polite"
            aria-atomic="true"
          >
            @if (noticeMessage(); as message) {
              {{ t()(message) }}
            }
          </p>
          <section
            class="conversation"
            aria-labelledby="workspace-conversation-heading"
            [hidden]="!expanded()"
          >
            <h2 id="workspace-conversation-heading" class="sr-only">
              {{ t()('workspaceConversation') }}
            </h2>
            @if (assistantEnabled()) {
              <erp-workspace-assistant
                [open]="expanded()"
                (focusPrompt)="focusInput()"
                (draft)="input.setValue($event); focusInput()"
                (cleared)="input.reset(); startAssistance(); focusInput()"
              />
            }
          </section>
          @if (picker(); as selection) {
            <ng-container [ngTemplateOutlet]="selection.results" />
          } @else if (!expanded()) {
            @if (literalAnswer(); as answer) {
              <section aria-labelledby="workspace-article-results">
                <h3 id="workspace-article-results">
                  {{ t()('articleSearchResults') }}
                </h3>
                <erp-article-search-evidence
                  [matches]="answer.matches"
                  [hasMore]="false"
                  [filter]="null"
                  [literalQuery]="answer.query"
                  [scopeLabel]="answer.scopeLabel"
                  [evidenceCurrent]="literalEvidenceCurrent"
                />
              </section>
            }
            @if (currentLiteralAttempt(); as attempt) {
              <a
                class="button full-search"
                [routerLink]="searchRoute"
                [queryParams]="navigation.searchParams(attempt.query)"
                [info]="navigation.searchInfo(attempt.query)"
              >
                {{ t()('showAllSearchResults') }}
              </a>
            }
            @if (clarification()?.kind === 'stock') {
              <a class="button" [routerLink]="stockRoute">
                {{ t()('workspaceGoalStockForm') }}
              </a>
            }
            @for (group of groups(); track group.key) {
              <section
                class="group"
                [attr.aria-labelledby]="'group-' + group.key"
              >
                <div class="group-heading">
                  <h3 [id]="'group-' + group.key">
                    {{ group.title }}
                    @if (group.more) {
                      · {{ t()('searchMore') }}
                    }
                  </h3>
                  @if (group.key === 'frequentSearch') {
                    <button
                      type="button"
                      hlmBtn
                      variant="ghost"
                      class="icon"
                      [attr.aria-label]="t()('resetFrequentSearch')"
                      [title]="t()('resetFrequentSearch')"
                      (click)="resetFrequent()"
                    >
                      <svg lucideRotateCcw aria-hidden="true"></svg>
                    </button>
                  }
                </div>
                <ul
                  role="listbox"
                  [attr.aria-labelledby]="'group-' + group.key"
                >
                  @for (item of group.items; track item.index) {
                    <li
                      role="option"
                      [id]="'search-item-' + item.index"
                      [attr.aria-selected]="active() === item.index"
                      (mousemove)="active.set(item.index)"
                      (mousedown)="$event.preventDefault()"
                      (click)="run(item)"
                    >
                      <span class="item-icon" aria-hidden="true">
                        @switch (item.kind) {
                          @case ('keyword') {
                            <svg lucideSearch></svg>
                          }
                          @case ('article') {
                            <svg lucidePackage></svg>
                          }
                          @case ('partner') {
                            <svg lucideBuilding></svg>
                          }
                          @case ('record') {
                            <svg lucideFileText></svg>
                          }
                          @case ('task') {
                            <svg lucideListChecks></svg>
                          }
                          @case ('ask') {
                            <svg lucideSparkles></svg>
                          }
                          @case ('page') {
                            <svg lucideFilter></svg>
                          }
                          @default {
                            <svg lucideCornerDownLeft></svg>
                          }
                        }
                      </span>
                      <span class="item-text">
                        <bdi>{{ item.title }}</bdi>
                        @if (item.detail) {
                          <small
                            ><bdi>{{ item.detail }}</bdi></small
                          >
                        }
                      </span>
                      <span class="item-hint" aria-hidden="true">↵</span>
                    </li>
                  }
                </ul>
              </section>
            }
            @if (!input.value.trim() && !pageScoped()) {
              <details
                class="group shortcuts"
                [open]="!items().length && !attention.enabled()"
              >
                <summary>{{ t()('workspaceWorkflowLinks') }}</summary>
                <ng-content />
              </details>
            }
            @if (history().length) {
              <details class="group">
                <summary>{{ t()('assistantRecentGoals') }}</summary>
                <ol class="history">
                  @for (entry of history(); track entry) {
                    <li>
                      <bdi>{{ entry.text }}</bdi> — {{ t()(entry.message) }}
                    </li>
                  }
                </ol>
              </details>
            }
          }
        </div>
        @if (preview(); as item) {
          <aside class="preview" aria-live="polite">
            <p class="eyebrow">
              {{ t()(item.kind === 'article' ? 'searchArticle' : 'partners') }}
            </p>
            <h2>
              <bdi>{{ item.name }}</bdi>
            </h2>
            <p class="code">
              <bdi>{{ item.code }}</bdi>
            </p>
            @if (item.facts.length) {
              <dl>
                @for (fact of item.facts; track fact.label) {
                  <dt>{{ t()(fact.label) }}</dt>
                  <dd>{{ fact.value }}</dd>
                }
              </dl>
            }
            <div class="actions">
              @for (link of item.links; track link.label; let first = $first) {
                <a
                  class="button"
                  [class.primary]="first"
                  [routerLink]="link.route"
                  [queryParams]="link.query"
                  (click)="closeCenter()"
                  >{{ t()(link.label) }}</a
                >
              }
            </div>
          </aside>
        }
      </div>
      @if (expanded()) {
        <form
          class="composer"
          (submit)="$event.preventDefault(); sendFollowUp()"
        >
          <textarea
            #goalInput
            id="workspace-goal"
            [formControl]="input"
            [attr.aria-label]="t()('searchFollowUp')"
            [placeholder]="t()('searchFollowUp')"
            [attr.aria-invalid]="invalidInput() || null"
            [attr.aria-describedby]="
              noticeMessage() ? 'workspace-goal-notice' : null
            "
            [readOnly]="assistant()?.working()"
            rows="2"
            maxlength="600"
            enterkeyhint="send"
            (input)="notice.set(null)"
            (keydown)="composerKey($event)"
          ></textarea>
          <ng-container [ngTemplateOutlet]="attachment" />
          <button
            type="submit"
            hlmBtn
            class="send"
            [attr.aria-label]="t()('assistantSend')"
            [disabled]="!question().trim() || assistant()?.working()"
          >
            <svg lucideSend aria-hidden="true"></svg>
            <span>{{ t()('assistantSend') }}</span>
          </button>
        </form>
      } @else if (!picker()) {
        <div class="center-foot">
          <span><kbd>↑</kbd> <kbd>↓</kbd> {{ t()('searchKeysSelect') }}</span>
          <span><kbd>↵</kbd> {{ t()('searchKeysOpen') }}</span>
          @if (assistantEnabled() && assistant()) {
            <span><kbd>Ctrl ↵</kbd> {{ t()('searchKeysAsk') }}</span>
          }
          <span><kbd>Esc</kbd> {{ t()('searchBack') }}</span>
          <span class="foot-scope">{{ t()('searchVerifiedScope') }}</span>
        </div>
      }
    </dialog>
  `,
  styleUrl: './workspace-conversation-compact.css',
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }

    kbd {
      font: 0.75rem var(--font-mono);
      padding: 0 0.4em;
      border: var(--border-width) solid var(--edge);
      border-block-end-width: 2px;
      border-radius: var(--radius-sm);
      color: var(--muted);
      background: var(--surface);
    }

    .search-trigger {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      inline-size: 100%;
      min-block-size: 44px;
      padding-inline: var(--space-4) var(--space-2);
      border: var(--border-width) solid var(--edge-strong);
      border-radius: var(--radius-lg);
      color: var(--muted);
      background: var(--nav);
      font-weight: 400;
      text-align: start;
      cursor: text;
    }

    .phone-search {
      display: none;
    }
    .search-trigger:hover {
      border-color: var(--accent);
    }

    .trigger-text {
      flex: 1;
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .search-center {
      inline-size: min(68rem, calc(100vw - 2rem));
      max-block-size: calc(100dvh - 8rem);
      margin: 6rem auto auto;
      padding: 0;
      border: 0;
      border-radius: calc(var(--radius-lg) * 1.4);
      color: var(--ink);
      background: var(--surface);
      box-shadow:
        0 24px 64px rgb(16 24 40 / 30%),
        0 0 0 1px var(--edge);
      overflow: hidden;
    }

    .search-center[open] {
      display: flex;
      flex-direction: column;
    }

    /* Keep the same top edge and width as search; only the transcript scrolls. */
    .search-center.conversing {
      block-size: 44rem;
    }

    .chat-title {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin-inline-end: auto;
      font-size: 1.1rem;
      font-weight: 600;
    }

    .chat-title svg {
      color: var(--accent);
    }

    .clear-chat {
      color: var(--muted);
    }

    .composer {
      display: flex;
      align-items: end;
      gap: var(--space-2);
      margin: var(--space-3) var(--space-5) var(--space-5);
      padding: var(--space-3);
      border: var(--border-width) solid var(--edge-strong);
      border-radius: var(--radius-lg);
      background: var(--nav);
    }

    .composer:focus-within {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-soft);
    }

    .composer textarea {
      flex: 1;
      field-sizing: content;
      min-inline-size: 0;
      min-block-size: 3.5rem;
      max-block-size: 20dvh;
      resize: none;
      border: 0;
      padding: var(--space-1);
      background: transparent;
      color: var(--ink);
      font: inherit;
      font-size: 1.1rem;
    }

    .composer textarea:focus-visible {
      outline: none;
    }

    .composer textarea::placeholder {
      color: var(--muted);
    }

    .search-center::backdrop {
      background: rgb(17 21 27 / 40%);
      backdrop-filter: blur(3px);
    }

    .center-head {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border-block-end: var(--border-width) solid var(--edge);
    }

    .center-head form {
      flex: 1;
      min-inline-size: 0;
    }

    .reference-picker {
      display: flex;
    }

    .reference-picker input {
      min-inline-size: 0;
    }

    .center-head form input {
      inline-size: 100%;
      border: 0;
      background: transparent;
      font-size: 1.3rem;
      padding-inline: 0;
    }

    .center-head form input:focus-visible {
      outline: none;
    }

    .lead {
      color: var(--muted);
      margin-inline: var(--space-2);
    }

    .icon {
      display: inline-grid;
      place-items: center;
      min-inline-size: var(--control);
      padding: 0 var(--space-2);
      border-color: transparent;
      background: transparent;
    }

    .scope-chip {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
      border-radius: 999px;
      color: var(--accent);
      background: var(--accent-soft);
      font-size: 0.85rem;
      font-weight: 600;
      white-space: nowrap;
      flex: 0 1 auto;
      min-inline-size: 0;
      max-inline-size: 45%;
    }

    .scope-label {
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .scope-chip:not(:has(button)) {
      padding-inline-end: var(--space-3);
    }

    .scope-chip button {
      min-block-size: 1.6rem;
      padding: 0 var(--space-1);
      border: 0;
      color: inherit;
      background: transparent;
    }

    .scope-chip svg {
      inline-size: 1rem;
      block-size: 1rem;
    }

    .center-body {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      min-block-size: 0;
      overflow: hidden;
    }

    .center-body:has(.page-filters) {
      grid-template-rows: auto minmax(0, 1fr);
    }

    /* Reserve the preview track for the result set, independent of hover. */
    @media (width > 760px) {
      .center-body.with-preview {
        grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      }
      .with-preview .results {
        min-block-size: min(16rem, 40dvh);
      }
    }

    .conversing .center-body {
      flex: 1;
    }

    .results {
      overflow: auto;
      padding: var(--space-2) var(--space-3) var(--space-3);
      overflow-wrap: anywhere;
    }

    .results .feedback {
      margin: var(--space-2);
    }

    .results .feedback:empty {
      display: none;
    }

    .group {
      padding-block: var(--space-2) 0;
    }

    .group-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .group h3,
    .group summary,
    .preview .eyebrow {
      margin: var(--space-1) var(--space-3) var(--space-1);
      color: var(--muted);
      font-size: 0.72rem;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li[role='option'] {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius);
      cursor: pointer;
    }

    li[aria-selected='true'] {
      background: var(--accent-soft);
      box-shadow: inset 3px 0 0 var(--accent);
    }

    .item-icon {
      display: grid;
      place-items: center;
      inline-size: 2rem;
      block-size: 2rem;
      flex: none;
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius-sm);
      color: var(--accent);
      background: var(--nav);
    }

    .item-icon svg {
      inline-size: 1rem;
      block-size: 1rem;
    }

    .item-text {
      flex: 1;
      min-inline-size: 0;
    }

    .item-text small {
      display: block;
      color: var(--muted);
      font-size: 0.8rem;
    }

    .item-hint {
      color: var(--muted);
    }

    li[aria-selected='false'] .item-hint {
      visibility: hidden;
    }

    .page-filters {
      grid-column: 1 / -1;
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: var(--space-2);
      padding: var(--space-3) var(--space-4);
      border-block-end: var(--border-width) solid var(--edge);
      font-size: 0.9rem;
    }

    .page-filters .actions {
      margin: 0;
      gap: var(--space-2);
    }

    .shortcuts:not(:has(a)) {
      display: none;
    }

    .group summary {
      cursor: pointer;
      padding-block: var(--space-2);
    }

    @media (any-pointer: coarse) {
      li[role='option'],
      .group summary {
        min-block-size: 44px;
        align-content: center;
      }
    }

    .conversation {
      padding: var(--space-2);
    }

    .full-search {
      margin: var(--space-2);
    }

    .history {
      padding-inline-start: var(--space-6);
    }

    .preview {
      contain: size;
      overflow-wrap: anywhere;
      overflow: auto;
      padding: var(--space-5);
      border-inline-start: var(--border-width) solid var(--edge);
      background: var(--nav);
    }

    .preview .eyebrow {
      margin-inline: 0;
    }

    .preview h2 {
      margin: var(--space-1) 0 0;
      font-size: 1.35rem;
      line-height: 1.3;
    }

    .preview .code {
      margin: var(--space-1) 0 var(--space-4);
      color: var(--muted);
    }

    .preview dl {
      display: grid;
      grid-template-columns: fit-content(50%) minmax(0, 1fr);
      gap: var(--space-1) var(--space-4);
      margin: 0 0 var(--space-4);
    }

    .preview dt {
      color: var(--muted);
    }

    .preview dd {
      margin: 0;
    }

    .preview .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }

    .center-foot {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-4);
      padding: var(--space-2) var(--space-4);
      border-block-start: var(--border-width) solid var(--edge);
      color: var(--muted);
      background: var(--nav);
      font-size: 0.78rem;
    }

    .foot-scope {
      margin-inline-start: auto;
    }

    @media (max-width: 760px), (any-pointer: coarse) {
      .scope-chip button {
        min-inline-size: 44px;
        min-block-size: 44px;
      }
    }

    @media (max-width: 760px) {
      .search-trigger {
        padding-inline: var(--space-2);
      }
      .phone-search {
        display: block;
        color: var(--accent);
      }
      .search-trigger kbd,
      .center-foot {
        display: none;
      }

      .search-center,
      .search-center.conversing {
        inline-size: 100vw;
        max-inline-size: 100vw;
        block-size: 100dvh;
        max-block-size: 100dvh;
        margin: 0;
        border-radius: 0;
      }

      /* Reserve the same space for the search icon and the Back button. */
      .center-head:has(> .scope-chip) {
        display: grid;
        grid-template-columns: 44px minmax(0, 1fr) auto auto;
        gap: var(--space-1);
        padding-block: var(--space-2);
      }

      .center-head:has(> .scope-chip) .lead {
        display: block;
        justify-self: center;
      }

      .scope-chip {
        max-inline-size: 100%;
        justify-self: start;
        padding-block: 0;
      }

      .scope-chip + form {
        grid-column: 1 / -1;
        grid-row: 2;
      }

      .preview {
        display: none;
      }
      .center-body:has(.page-filters) {
        display: block;
        overflow: auto;
      }
    }

    @media (max-width: 420px) {
      .center-head {
        gap: var(--space-1);
        padding-inline: var(--space-2);
      }

      .center-head form input {
        font-size: max(1rem, 16px);
      }
    }

    @media (max-width: 360px) {
      .center-head .lead {
        display: none;
      }

      .scope-chip + form input::placeholder {
        letter-spacing: -0.04em;
      }
    }

    @media (width > 760px) and (max-height: 34rem) {
      .search-center {
        margin-block-start: var(--space-2);
        max-block-size: calc(100dvh - 2 * var(--space-2));
      }
      .center-foot {
        display: none;
      }
      .page-filters {
        max-block-size: 35dvh;
        overflow: auto;
      }
    }
  `,
})
export class WorkspaceGoalInput {
  private readonly api = inject(ArticleApi);
  readonly modules = input.required<readonly ModuleManifest[]>();
  private readonly habits = inject(SearchHabits);
  private readonly ranking = inject(SearchRanking).session;
  private readonly destinations = computed(() =>
    searchDestinations(this.modules()).filter(
      ({ id }) => id !== 'products' || this.api.canSearchArticles(),
    ),
  );
  protected readonly navigation = inject(WorkspaceGoalNavigation);
  private readonly router = inject(Router);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  protected readonly expanded = signal(false);
  protected readonly interacting = signal(false);
  private readonly center =
    viewChild.required<ElementRef<HTMLDialogElement>>('center');
  private readonly goalInput =
    viewChild.required<ElementRef<HTMLInputElement | HTMLTextAreaElement>>(
      'goalInput',
    );
  private readonly searchCenter = inject(SearchCenter);
  protected readonly attention = inject(WorkspaceAttentionFeed);
  private readonly records = inject(WorkspaceRecords);
  protected readonly picker = this.searchCenter.picker;
  private readonly live = signal<{
    query: string;
    articles: CatalogArticle[];
    articlesMore: boolean;
    partners: PartnerReference[];
    partnersMore: boolean;
    records: RecordHit[];
    recordsMore: boolean;
    classes: ClassificationCandidate[];
  } | null>(null);
  private liveTimer?: ReturnType<typeof setTimeout>;
  private liveRequest?: AbortController;
  protected readonly history = signal<
    readonly { text: string; message: Message }[]
  >([]);
  private readonly pageContext = inject(PageSearch).context;
  private readonly pageSearch = computed(() => {
    const context = this.pageContext();
    return context && (context.available?.() ?? true) ? context : null;
  });
  // The page scope can be left for one search; it returns with the next page.
  protected readonly pageScoped = linkedSignal(() => !!this.pageSearch());
  protected readonly pageLabel = computed(() => {
    const context = this.pageSearch();
    return context ? this.t()(context.label) : '';
  });
  protected readonly placeholder = computed(() => {
    const placeholder = this.pageSearch()?.placeholder;
    return this.t()(placeholder ?? 'workspaceGoalPlaceholder');
  });
  protected readonly pageFilters = computed(() =>
    this.pageSearch()?.filters?.(),
  );
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );
  protected readonly onHome = computed(
    () => this.url().split(/[?#]/u)[0] === '/',
  );
  protected readonly canGoBack = computed(
    () => this.expanded() || this.question().trim() !== '',
  );
  private readonly showSuggestions = computed(
    () =>
      this.interacting() &&
      !this.picker() &&
      !this.expanded() &&
      !this.question().trim(),
  );
  protected readonly groups = computed(() => {
    if (this.expanded() || this.picker()) return [];
    const t = this.t();
    const text = this.question().trim();
    const live = this.live();
    const scope = recordScopeQuery(this.api.grant()) ?? {};
    let index = 0;
    const groups: SearchGroup[] = [];
    const add = (
      key: string,
      title: string,
      items: Omit<SearchItem, 'index'>[],
      more = false,
    ) => {
      if (items.length)
        groups.push({
          key,
          title,
          more,
          items: items.map((item) => ({ ...item, index: index++ })),
        });
    };
    if (this.pageScoped() && text && this.isPageQuery(text))
      add('page', t('searchOnThisPage'), [
        {
          kind: 'page',
          title: `${t('searchPageFor')} “${text}”`,
          detail: this.pageLabel(),
        },
      ]);
    if (live && live.query === text) {
      const [record] = live.records;
      if (record)
        add(
          'records',
          t(recordNumberTitles[record.kind]),
          live.records.map((hit) => ({
            kind: 'record',
            title: hit.number,
            detail: hit.detail,
            route: hit.route,
            query: hit.query,
          })),
          live.recordsMore,
        );
      add(
        'articles',
        t('products'),
        live.articles.map((article) => ({
          kind: 'article',
          title: article.sku,
          detail: article.name,
          article,
          route: ['/products', article.id],
          query: scope,
        })),
        live.articlesMore,
      );
      add(
        'partners',
        t('partners'),
        live.partners.map((partner) => ({
          kind: 'partner',
          title: partner.name,
          detail: partner.code,
          partner,
          route: [partnersRoute, partner.id],
          query: scope,
        })),
        live.partnersMore,
      );
      // Canonical names and synonyms find their article classes.
      add(
        'classes',
        t('articleClasses'),
        live.classes.map((candidate) => ({
          kind: 'record',
          title: candidate.label,
          detail: `${t('revision')} ${candidate.revision}`,
          route: [
            classificationRoute,
            candidate.id,
            'revisions',
            String(candidate.revision),
          ],
          query: scope,
        })),
      );
    }
    if (this.showSuggestions()) {
      const today = this.pageScoped() ? [] : this.attention.today().items;
      if (today.length)
        add(
          'today',
          t('attentionToday'),
          today.map(({ count, label, route, query }) => ({
            kind: 'task',
            title: `${count.toLocaleString(this.preferences.locale())} ${t(label)}`,
            route: [route],
            query,
          })),
        );
      const path = this.url().split(/[?#]/u)[0];
      const [favorites, recent] = this.records.suggestions(
        path,
        this.pageScoped(),
      );
      const record = (
        entry: (typeof recent.items)[number],
      ): Omit<SearchItem, 'index'> => ({
        kind: 'record',
        title: entry.label,
        detail: t(entry.area),
        route: entry.route,
        query: entry.query,
      });
      const candidates = recent.items.map((entry) => ({
        count: this.habits.recordCounts().get(entry.key) ?? 0,
        item: record(entry),
      }));
      const page = this.pageScoped() ? this.pageSearch() : null;
      if (page || this.navigation.canOpenSearch()) {
        for (const { term, count } of this.habits.terms(page?.label ?? null)) {
          candidates.push({
            count,
            item: { kind: 'keyword', title: term, detail: t('reuseSearch') },
          });
        }
      }
      if (!this.pageScoped()) {
        for (const { id, label, route, area } of this.destinations()) {
          if (route === path) continue;
          candidates.push({
            count: this.habits.areaCounts().get(id) ?? 0,
            item: {
              kind: 'action',
              title: t(label),
              detail: area === label ? undefined : t(area),
              route: [route],
            },
          });
        }
      }
      const ranking = this.ranking();
      const frequent = candidates
        .filter(({ count }) => count >= 2)
        .sort(
          (a, b) =>
            b.count - a.count ||
            (ranking?.weight(b.item.route) ?? 0) -
              (ranking?.weight(a.item.route) ?? 0),
        )
        .slice(0, 2)
        .map(({ item }) => item);
      add(
        favorites.label,
        t(favorites.label),
        favorites.items.slice(0, 6 - index - frequent.length).map(record),
      );
      add('frequentSearch', t('frequentSearch'), frequent);
      add(
        recent.label,
        t(recent.label),
        candidates
          .map(({ item }) => item)
          .filter((item) => item.kind === 'record' && !frequent.includes(item))
          .slice(0, 6 - index),
      );
    } else if (text && !recordNumberQuery(text)) {
      add(
        'actions',
        t('searchActions'),
        this.matchingCommands()
          .slice(0, 4)
          .map(([, message]) => ({ kind: 'action', title: t(message) })),
      );
    }
    const askable =
      this.assistantEnabled() &&
      validAssistantQuestion(text) &&
      !parseWorkspaceGoal(text);
    if (text && askable)
      add('ask', t('searchAsk'), [
        { kind: 'ask', title: `${t('searchAskAssistant')} “${text}”` },
      ]);
    return groups;
  });
  protected readonly items = computed(() =>
    this.groups().flatMap((group) => group.items),
  );
  // A late owner response must never move Enter onto a different option,
  // but one that leaves the chosen option in its place keeps it chosen.
  protected readonly active = linkedSignal<readonly SearchItem[], number>({
    source: this.items,
    computation: (items, previous) => {
      const before = previous?.source[previous.value];
      const now = previous ? items[previous.value] : undefined;
      return before &&
        now &&
        before.kind === now.kind &&
        before.title === now.title &&
        before.detail === now.detail &&
        JSON.stringify([before.route, before.query]) ===
          JSON.stringify([now.route, now.query])
        ? now.index
        : -1;
    },
  });
  protected readonly hasPreviewResults = computed(
    () =>
      !this.expanded() &&
      this.items().some((item) => item.article || item.partner),
  );
  protected readonly preview = computed(() => {
    const item = this.items()[this.active()];
    const scope = recordScopeQuery(this.api.grant()) ?? {};
    if (item?.article) {
      const { article } = item;
      const facts: { label: Message; value: string }[] = [];
      if (article.management)
        facts.push({
          label: 'pimLifecycle',
          value: this.t()(lifecycleLabels[article.management.lifecycle]),
        });
      const links: PreviewLink[] = [
        { label: 'searchOpen', route: ['/products', article.id], query: scope },
      ];
      if (this.navigation.allowsGoal('bom-explorer'))
        links.push(
          {
            label: 'bomDirectory',
            route: [bomExplorerRoute],
            query: { ...scope, sku: article.sku },
          },
          {
            label: 'bomWhereUsed',
            route: [bomExplorerRoute, 'where-used', article.sku],
            query: scope,
          },
        );
      return {
        kind: 'article' as const,
        name: article.name,
        code: article.sku,
        facts,
        links,
      };
    }
    if (item?.partner) {
      const { partner } = item;
      return {
        kind: 'partner' as const,
        name: partner.name,
        code: partner.code,
        facts: partner.roles.length
          ? [
              {
                label: 'partnerRole' as Message,
                value: partner.roles.map((role) => this.t()(role)).join(', '),
              },
            ]
          : [],
        links: [
          {
            label: 'searchOpen' as Message,
            route: [partnersRoute, partner.id],
            query: scope,
          },
        ],
      };
    }
    return null;
  });
  private readonly identity = inject(BrowserIdentity);
  protected readonly assistantEnabled = computed(
    () => this.identity.available()?.workspaceAssistant === true,
  );
  protected readonly assistant = viewChild(WorkspaceAssistant);
  // A spreadsheet of customers, suppliers or articles goes to the assistant,
  // which answers with Master Data's dry run and a proposal to import it.
  protected readonly importAccept = importAccept;
  protected readonly canImport = computed(
    () =>
      this.assistantEnabled() &&
      (this.api.grant()?.permissions.includes(importGrants.check) ?? false),
  );

  protected async attach(picker: HTMLInputElement) {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file || this.busy() || this.assistant()?.working()) return;
    this.startAssistance();
    this.expanded.set(true);
    this.active.set(-1);
    this.focusInput();
    await this.assistant()?.ask(this.t()('assistantImportQuestion'), file);
  }
  protected readonly stockRoute = stockThresholdRoute;
  protected readonly searchRoute = extendedSearchRoute;
  protected readonly nameSearch = this.navigation.onArticleNameSearch;
  protected readonly articleSearchAvailable = computed(() =>
    this.navigation.allowsGoal('article'),
  );
  protected readonly literalSearchEnabled = computed(
    () => this.identity.available()?.workspaceArticleSearch === true,
  );
  private readonly literalContext = computed(() => ({
    scope: this.api.scopedContext(),
    allowed: this.articleSearchAvailable(),
    enabled: this.literalSearchEnabled(),
  }));
  private readonly literalAttempt = signal<{
    context: ReturnType<WorkspaceGoalInput['literalContext']>;
    query: string;
    scopeLabel: string;
    result: LiteralResult | null;
  } | null>(null);
  private literalRequest?: AbortController;
  protected readonly currentLiteralAttempt = computed(() => {
    const attempt = this.literalAttempt();
    return attempt?.context === this.literalContext() ? attempt : null;
  });
  protected readonly literalAnswer = computed(() => {
    const attempt = this.currentLiteralAttempt();
    return attempt?.result && 'page' in attempt.result
      ? {
          matches: attempt.result.page.items.slice(0, 5),
          query: attempt.query,
          scopeLabel: attempt.scopeLabel,
          legacy: attempt.result.page.legacy,
        }
      : null;
  });
  protected readonly literalEvidenceCurrent = () =>
    this.literalAnswer() !== null && this.api.credentialStillCurrent();
  readonly input = new FormControl('', { nonNullable: true });
  protected readonly question = toSignal(this.input.valueChanges, {
    initialValue: this.input.value,
  });
  readonly busy = signal(false);
  readonly notice = signal<Message | Clarification | null>(null);
  readonly clarification = computed(() => {
    const notice = this.notice();
    return notice &&
      typeof notice !== 'string' &&
      this.navigation.allowsGoal(notice.kind)
      ? notice
      : null;
  });
  readonly noticeMessage = computed(() => {
    const attempt = this.currentLiteralAttempt();
    if (attempt) {
      const { result } = attempt;
      if (!result) return 'articleSearchPending';
      if ('error' in result) {
        if (result.error === 'denied') return 'articleSearchDenied';
        if (result.error === 'invalid') return 'articleSearchInvalid';
        return 'articleSearchUnavailable';
      }
      if (result.page.truncated) return 'articleSearchIncomplete';
      return result.page.items.length
        ? 'articleSearchFound'
        : 'articleSearchEmpty';
    }
    const notice = this.notice();
    if (typeof notice !== 'object' || notice === null) return notice;
    return this.clarification()?.message ?? 'workspaceGoalDenied';
  });
  readonly invalidInput = computed(() => {
    const notice = this.notice();
    return (
      notice === 'workspaceGoalEmpty' ||
      notice === 'assistantInputInvalid' ||
      notice === 'workspaceGoalClarify' ||
      this.noticeMessage() === 'articleSearchInvalid' ||
      this.clarification() !== null
    );
  });
  private readonly matchingCommands = computed(() => {
    const t = this.t();
    const allowed = commands.filter(
      ([kind]) =>
        this.navigation.allowsGoal(kind) &&
        (kind !== 'article-classes' ||
          !this.navigation.allowsGoal('classified-articles')),
    );
    // A generic verb alone must not match unrelated commands once the
    // user has also supplied a subject.
    const words = this.question()
      .toLocaleLowerCase()
      .split(/[^\p{L}\d]+/u)
      .filter((word) => word.length >= 3);
    if (!words.length) return [];
    return allowed.filter(([, message]) => {
      const label = t(message).toLocaleLowerCase();
      return words.every(
        (word) => label.includes(word) || label.includes(word.slice(0, 5)),
      );
    });
  });

  constructor() {
    this.attention.watch(() => this.showSuggestions() && !this.pageScoped());
    const activeSearch = toSignal(
      this.router.events.pipe(
        filter(
          (event): event is NavigationEnd => event instanceof NavigationEnd,
        ),
        map((event) => event.urlAfterRedirects),
        startWith(this.router.url),
        map((url) => {
          const tree = this.router.parseUrl(url);
          const path = tree.root.children['primary']?.segments
            .map(({ path }) => path)
            .join('/');
          return path === extendedSearchRoute.slice(1)
            ? tree.queryParamMap
            : null;
        }),
      ),
    );
    const bookmark = computed(() => {
      const params = activeSearch();
      const selected = recordScopeQuery(this.api.grant());
      if (!params || !selected || !this.navigation.canOpenSearch()) return null;
      const scope = recordLinkScope(params);
      return scope &&
        scope !== 'invalid' &&
        scope.tenant_id === selected.tenant.toLowerCase() &&
        scope.organization_id === selected.organization.toLowerCase()
        ? (parseSearchOptions(params)?.query ?? null)
        : null;
    });
    effect(() => {
      this.api.scopedContext();
      this.stopLive();
      this.live.set(null);
      this.input.reset();
      this.notice.set(null);
      this.history.set([]);
      this.expanded.set(false);
      this.interacting.set(false);
    });
    // A page can change its search itself (chips, Clear filters); show its
    // current text whenever the dialog is closed.
    effect(() => {
      const query = this.pageSearch()?.query();
      untracked(() => {
        if (query !== undefined && !this.center().nativeElement.open)
          this.input.setValue(query);
      });
    });
    effect(() => {
      const context = this.pageSearch();
      untracked(() => {
        this.input.setValue(context?.query() ?? '');
        const q = this.router.parseUrl(this.router.url).queryParams['q'];
        // Reopening a shared link replays its keyword once the page has rendered.
        if (
          context?.url === 'shared' &&
          typeof q === 'string' &&
          bookmarkSearchTerm(q) &&
          context.query() !== q
        )
          setTimeout(() => {
            if (this.pageSearch() === context) context.search(q);
          });
      });
    });
    effect(() => {
      const term = bookmark();
      if (term !== null) this.input.setValue(term);
    });
    effect(() => {
      const context = this.literalContext();
      untracked(() => {
        const attempt = this.literalAttempt();
        if (attempt && attempt.context !== context) {
          this.clearLiteralSearch();
          this.notice.set('articleSearchStale');
        }
      });
    });
    let from = this.router.url;
    let context = this.api.scopedContext();
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        from = this.router.url.split(/[?#]/u)[0];
        context = this.api.scopedContext();
        this.clearLiteralSearch();
        this.notice.set(null);
        this.interacting.set(false);
        this.expanded.set(false);
        this.closeCenter();
      } else if (
        event instanceof NavigationEnd &&
        context === this.api.scopedContext()
      ) {
        // Only a move to a known directory counts, never filters, anchors or record URLs.
        const area = this.destinations().find(
          ({ route }) => route === event.urlAfterRedirects,
        );
        if (area && area.route !== from) this.habits.visit(area.id);
      }
    });
    effect(() => {
      const request = this.searchCenter.openRequest();
      if (!request) return;
      untracked(() => {
        this.openCenter(request.ask ? '' : request.text || undefined);
        // A page's action (such as "Prepare" on a mail) asks the assistant.
        if (request.ask && this.assistantEnabled())
          this.sendFollowUp(request.text, request.label);
      });
    });
    effect((onCleanup) => {
      if (!this.picker()) return;
      untracked(() => this.openCenter());
      onCleanup(() => this.closeCenter());
    });
    inject(DestroyRef).onDestroy(() => {
      this.literalRequest?.abort();
      this.liveRequest?.abort();
      clearTimeout(this.liveTimer);
    });
  }

  @HostListener('document:keydown', ['$event'])
  protected shortcut(event: KeyboardEvent) {
    const target = event.target;
    const typing =
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
    if (
      ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') ||
      (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey)
    ) {
      event.preventDefault();
      this.openCenter();
    }
  }

  openCenter(text?: string) {
    const dialog = this.center().nativeElement;
    const ranking = this.ranking();
    if (
      !dialog.open &&
      !this.picker() &&
      ranking?.value() &&
      ranking.value()?.cadence !== 'off'
    )
      void ranking.load();
    if (text !== undefined) {
      this.input.setValue(text);
      this.editQuery();
    }
    if (!dialog.open) dialog.showModal();
    this.interacting.set(true);
    this.focusInput();
  }

  // Returns nothing: a false handler result would cancel every click inside.
  protected closeOnBackdrop(event: MouseEvent) {
    if (event.target === this.center().nativeElement) this.closeCenter();
  }

  closeCenter() {
    const dialog = this.center().nativeElement;
    if (dialog.open) dialog.close();
  }

  protected closed() {
    const picker = this.picker();
    if (picker) this.searchCenter.finish(picker);
    this.assistant()?.cancel();
    this.expanded.set(false);
    this.interacting.set(false);
    this.active.set(-1);
    this.notice.set(null);
    this.clearLiteralSearch();
    this.pageScoped.set(!!this.pageSearch());
    const page = this.pageSearch();
    this.input.setValue(page?.query() ?? '');
  }

  // Back steps out of the conversation, then clears the text, then closes.
  protected back() {
    if (this.picker()) return this.closeCenter();
    if (this.expanded()) {
      this.assistant()?.cancel();
      this.expanded.set(false);
      this.focusInput();
    } else if (this.input.value.trim()) {
      this.input.reset();
      this.editQuery();
      this.focusInput();
    } else this.closeCenter();
  }

  protected focusInput() {
    setTimeout(() => this.goalInput().nativeElement.focus());
  }

  protected leaveScope() {
    this.pageScoped.set(false);
    this.editQuery();
    this.focusInput();
  }

  protected navigate(event: KeyboardEvent) {
    if (
      event.key === 'Enter' &&
      (event.ctrlKey || event.metaKey) &&
      !event.isComposing &&
      this.assistantEnabled() &&
      this.assistant()
    ) {
      // Ctrl/Cmd+Enter asks the assistant directly instead of searching.
      event.preventDefault();
      this.sendFollowUp();
      return;
    }
    const count = this.items().length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!count) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.active.update((index) => (index + step + count + 1) % (count + 1));
      if (this.active() === count) this.active.set(-1);
      this.center()
        .nativeElement.querySelector(`#search-item-${this.active()}`)
        ?.scrollIntoView({ block: 'nearest' });
    } else if (
      event.key === 'Backspace' &&
      !this.input.value &&
      this.pageScoped()
    ) {
      event.preventDefault();
      this.leaveScope();
    }
  }

  protected enter() {
    const item = this.items()[this.active()];
    if (item) void this.run(item);
    else void this.submit();
  }

  protected resetFrequent() {
    this.habits.reset();
    this.focusInput();
  }

  protected async run(item: SearchItem) {
    if (
      this.busy() ||
      !this.api.credentialStillCurrent() ||
      this.items()[item.index] !== item
    )
      return;
    if (item.route) {
      const text = this.input.value;
      const context = this.api.scopedContext();
      this.searchCenter.remember(text);
      this.closeCenter();
      if (
        (await this.router.navigate(item.route, { queryParams: item.query })) &&
        context === this.api.scopedContext()
      ) {
        if (item.article || item.partner) this.habits.searched(text);
        void this.ranking()?.selected(item.route);
      }
      return;
    }
    if (item.kind === 'keyword') {
      this.input.setValue(item.title);
      this.editQuery();
      this.focusInput();
      return;
    }
    if (item.kind === 'page') {
      this.applyPage();
      return;
    }
    if (item.kind === 'ask') {
      this.sendFollowUp();
      return;
    }
    this.input.setValue(item.title);
    this.active.set(-1);
    await this.submit();
  }

  protected applyPage() {
    const page = this.pageSearch();
    if (!page) return;
    const text = this.input.value.trim();
    this.habits.searched(text, page.label);
    page.search(text);
    this.searchCenter.remember(text);
    // Compact keywords become part of the link; phrases stay in memory.
    const term = text ? bookmarkSearchTerm(text) : null;
    if (
      page.url === 'shared' &&
      (this.router.parseUrl(this.router.url).queryParams['q'] ?? null) !== term
    )
      void this.router.navigate([], {
        queryParams: { q: term },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    this.notice.set(null);
    this.closeCenter();
  }

  editQuery() {
    this.interacting.set(true);
    this.active.set(-1);
    this.clearLiteralSearch();
    this.notice.set(null);
    this.navigation.editArticleQuery();
    this.scheduleLive();
  }

  private stopLive() {
    clearTimeout(this.liveTimer);
    this.liveRequest?.abort();
  }

  // Goals and questions get no live lookups; only plain search terms do.
  private scheduleLive() {
    this.stopLive();
    const text = this.input.value.trim();
    // Business numbers find their records even when they also name a goal.
    if (recordNumberQuery(text) && !this.expanded()) {
      this.liveTimer = setTimeout(() => void this.readLive(text), 220);
      return;
    }
    const query =
      parseWorkspaceGoal(text) ||
      missingWorkspaceField(text) ||
      !this.isCatalogTerm(text)
        ? null
        : catalogSearchTerm(text);
    if (!query || query.length < 2 || this.expanded()) {
      this.live.set(null);
      return;
    }
    this.liveTimer = setTimeout(() => void this.readLive(query), 220);
  }

  // Quick, read-only lookups in the modules this session may read.
  private async readLive(query: string) {
    const request = new AbortController();
    this.liveRequest = request;
    const context = this.api.scopedContext();
    const headers = this.api.requestHeaders();
    const number = recordNumberQuery(query);
    if (number) {
      const records = await readRecordHits(
        number,
        {
          quotation:
            this.api.grant()?.permissions.includes(quotationGrants.read) ??
            false,
          'sales-order': this.api.canReadSales(),
          'purchase-order': this.api.canReadPurchaseOrders(),
        },
        recordScopeQuery(this.api.grant()) ?? {},
        headers,
        request.signal,
      ).catch(() => ({ items: [], more: false }));
      if (
        request.signal.aborted ||
        context !== this.api.scopedContext() ||
        !this.api.credentialStillCurrent()
      )
        return;
      this.live.set({
        query,
        articles: [],
        articlesMore: false,
        partners: [],
        partnersMore: false,
        records: records.items,
        recordsMore: records.more,
        classes: [],
      });
      return;
    }
    const serial = this.api.grant()?.permissions.includes(deliveredUnitRead)
      ? serialSearchTerm(query)
      : null;
    const [articles, partners, classes, units] = await Promise.all([
      this.api.canSearchArticles()
        ? readArticleCatalog(
            { kind: 'search', query },
            null,
            'relevance',
            headers,
            request.signal,
          ).catch(() => null)
        : null,
      this.api.canReadPartners() && partnerSearchQuery(query)
        ? listPartners(
            headers,
            request.signal,
            { role: '', text: query, sort: 'code' },
            null,
          ).catch(() => null)
        : null,
      // On the classes page the page search answers the same question.
      this.api.canReadClassification() &&
      validClassificationName(query) &&
      !(this.pageScoped() && this.pageSearch()?.label === 'articleClasses')
        ? resolveClassification(
            headers,
            request.signal,
            'classes',
            this.preferences.locale(),
            query,
          ).catch(() => null)
        : null,
      // A serial number opens its delivered unit; Inventory matches exactly.
      serial
        ? readDeliveredUnits(serial, { headers, signal: request.signal })
        : null,
    ]);
    if (
      request.signal.aborted ||
      context !== this.api.scopedContext() ||
      !this.api.credentialStillCurrent()
    )
      return;
    const unitScope = recordScopeQuery(this.api.grant()) ?? {};
    const unitHits: RecordHit[] =
      units?.kind === 'ok'
        ? units.value.slice(0, 4).map((unit) => ({
            kind: 'delivered-unit',
            number: this.t()('unitSerial').replace('{serial}', unit.serial),
            detail: [unit.sku, unit.version?.label].filter(Boolean).join(' · '),
            route: [deliveredUnitsRoute, unit.serial],
            query:
              units.value.length > 1
                ? { ...unitScope, unit: unit.id }
                : unitScope,
          }))
        : [];
    const articleItems =
      articles && 'page' in articles ? articles.page.items : [];
    const partnerItems = partners?.kind === 'ready' ? partners.items : [];
    this.live.set({
      query,
      articles: articleItems.slice(0, 4),
      articlesMore: articleItems.length > 4,
      partners: partnerItems.slice(0, 4),
      partnersMore: partnerItems.length > 4,
      records: unitHits,
      recordsMore: units?.kind === 'ok' && units.value.length > 4,
      classes: classes?.kind === 'ready' ? classes.value.matches : [],
    });
  }

  protected startAssistance() {
    this.notice.set(null);
    this.clearLiteralSearch();
  }

  protected composerKey(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    this.sendFollowUp();
  }

  // A page's action passes its own question and the label shown for it.
  protected sendFollowUp(asked?: string, label?: string) {
    const assistant = this.assistant();
    if (!assistant || assistant.working() || this.busy()) return;
    // The assistant contract accepts one line; keep pasted paragraphs readable.
    const text = (asked ?? this.input.value).replace(/[\r\n]+/g, ' ').trim();
    if (!text) return;
    if (!validAssistantQuestion(text)) {
      this.notice.set('assistantInputInvalid');
      this.focusInput();
      return;
    }
    this.stopLive();
    this.startAssistance();
    this.active.set(-1);
    this.live.set(null);
    this.expanded.set(true);
    this.input.reset();
    this.focusInput();
    void assistant.ask(text, undefined, label);
  }

  protected remember(entry: { text: string; message: Message }) {
    if (!this.api.credentialStillCurrent()) return;
    this.history.update((history) => [entry, ...history].slice(0, 10));
    this.searchCenter.remember(entry.text);
  }

  async submit() {
    if (this.busy() || this.assistant()?.working()) return;
    this.stopLive();
    const preview = this.currentLiteralAttempt();
    const text = this.input.value;
    const requestedTerm = requestedArticleTerm(text);
    if (preview && preview.query === (requestedTerm ?? text.trim())) {
      await this.openSearch(preview.query);
      return;
    }
    if (this.literalRequest) return;
    if (this.pageSearch() && this.pageScoped() && this.isPageQuery(text)) {
      this.applyPage();
      return;
    }
    if (!text.trim()) {
      this.notice.set('workspaceGoalEmpty');
      return;
    }
    const literal = this.literalSearchEnabled();
    const nameSearch = this.nameSearch();
    let goal = parseWorkspaceGoal(text, {
      allowBareSku:
        !literal &&
        !nameSearch &&
        /^(?=.*\d)[a-z\d]+-[a-z\d-]+$/i.test(text.trim()),
    });
    const missing = goal ? null : missingWorkspaceField(text);
    if (!goal && !missing && requestedTerm) {
      await this.searchLiteral(requestedTerm);
      return;
    }
    const catalogTerm = !goal && !missing && this.isCatalogTerm(text);
    if (
      literal &&
      catalogTerm &&
      (this.articleSearchAvailable() || !this.navigation.canOpenSearch())
    ) {
      await this.searchLiteral(text.trim());
      return;
    }
    if (!literal && !goal && !missing && nameSearch) {
      const filter = exactArticleName(text);
      if (filter) goal = { kind: 'article', filter };
    }
    if (!goal && catalogTerm) {
      const query = catalogSearchTerm(text);
      if (query) {
        await this.openSearch(query);
        return;
      }
    }
    if (!goal) {
      if (
        !missing &&
        !pilotQuote(text) &&
        this.assistantEnabled() &&
        validAssistantQuestion(text)
      ) {
        this.sendFollowUp();
        return;
      }
      this.notice.set(
        missing ? clarifications[missing] : 'workspaceGoalClarify',
      );
      return;
    }
    await this.openGoal(goal, text);
  }

  // Plain words search the open page; goals and questions keep the Workspace flow.
  private isPageQuery(text: string) {
    const trimmed = text.trim();
    return (
      !trimmed ||
      (!parseWorkspaceGoal(trimmed) &&
        !missingWorkspaceField(trimmed) &&
        !goalPrefix.test(trimmed) &&
        !accountChange.test(trimmed) &&
        !trimmed.endsWith('?') &&
        trimmed.split(/\s+/u).length <= 4)
    );
  }

  protected clearPage() {
    const page = this.pageSearch();
    this.input.reset();
    if (page?.clear) page.clear();
    else page?.search('');
    this.closeCenter();
  }

  private isCatalogTerm(text: string) {
    return (
      !goalPrefix.test(text.trim()) &&
      !orderSentence.test(text.trim()) &&
      !accountChange.test(text.trim()) &&
      !text.trimEnd().endsWith('?') &&
      !pilotQuote(text) &&
      pilotRead(text)?.source !== 'model'
    );
  }

  private async openSearch(query: string) {
    if (
      !this.navigation.canOpenSearch() ||
      !this.api.credentialStillCurrent()
    ) {
      this.notice.set('workspaceGoalDenied');
      return;
    }
    const scope = this.api.scopedContext();
    this.busy.set(true);
    try {
      if (await this.navigation.openSearch(query)) {
        if (scope === this.api.scopedContext()) {
          this.habits.searched(query);
          this.remember({ text: query, message: 'workspaceHistoryOpened' });
        }
        return;
      }
    } catch {
      // Route failures must not expose the request.
    } finally {
      this.busy.set(false);
    }
    if (scope === this.api.scopedContext())
      this.notice.set('workspaceGoalNotOpened');
  }

  protected async openGoal(goal: WorkspaceGoal, text: string) {
    if (this.busy()) return;
    if (!this.navigation.allowsGoal(goal.kind)) {
      this.notice.set('workspaceGoalDenied');
      return;
    }
    const scope = this.api.scopedContext();
    this.notice.set(null);
    this.busy.set(true);
    let opened = false;
    try {
      opened = await this.navigation.open(goal);
    } catch {
      // Route failures must not expose the request.
    } finally {
      this.busy.set(false);
    }
    if (scope !== this.api.scopedContext()) return;
    if (!opened) this.notice.set('workspaceGoalNotOpened');
    else {
      this.remember({ text, message: 'workspaceHistoryOpened' });
      this.expanded.set(false);
      if (goal.kind !== 'article') this.input.reset();
      // A goal for the page already open does not navigate, so the modal
      // search would stay open over the page it just prepared.
      this.closeCenter();
    }
  }

  private clearLiteralSearch() {
    this.literalRequest?.abort();
    this.literalRequest = undefined;
    this.literalAttempt.set(null);
  }

  private async searchLiteral(query: string) {
    this.clearLiteralSearch();
    this.notice.set(null);
    const context = this.literalContext();
    const grant = this.api.grant();
    if (!context.allowed || !grant) {
      this.notice.set('articleSearchDenied');
      return;
    }
    if (!catalogSearchTerm(query)) {
      this.notice.set('articleSearchInvalid');
      return;
    }

    const controller = new AbortController();
    this.literalRequest = controller;
    const attempt = { context, query, scopeLabel: this.api.scopeLabel(grant) };
    const isCurrent = () =>
      this.literalRequest === controller &&
      context === this.literalContext() &&
      this.api.credentialStillCurrent();
    this.literalAttempt.set({ ...attempt, result: null });
    try {
      const result = await readArticleCatalog(
        { kind: 'search', query },
        null,
        'relevance',
        this.api.requestHeaders(),
        controller.signal,
      );
      if (isCurrent()) {
        this.literalAttempt.set({
          ...attempt,
          result,
        });
        const message = this.noticeMessage();
        if (message) this.remember({ text: query, message });
      }
    } finally {
      if (this.literalRequest === controller) this.literalRequest = undefined;
    }
  }
}
