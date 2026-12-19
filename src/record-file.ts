import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  inject,
  input,
  output,
  type TemplateRef,
} from '@angular/core';
import { RouterLink, type Params } from '@angular/router';
import {
  LucideArrowUpRight,
  LucideOctagonExclamationPoint,
  LucidePaperclip,
  LucideTriangleExclamationPoint,
} from '@lucide/angular';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import { Preferences } from './preferences';
import { ProcessStrip, type ProcessStage } from './process-strip';
import type { StageSeverity, TimelineAttachment } from './record-file-api';
import { RecordTimeline, type TimelineItem } from './record-timeline';
import { PageHeading, type Crumb } from './ui';

export interface FileLink {
  readonly key: string;
  readonly label: string;
  /** The kind and the owner's state word, translated where known. */
  readonly detail?: string;
  readonly route?: readonly string[];
  readonly queryParams?: Params;
}

export interface FileFact {
  readonly label: string;
  readonly value: string;
  /** Shows the value with the person's initials. */
  readonly person?: boolean;
}

export interface FileHint {
  readonly severity: Exclude<StageSeverity, 'ok'>;
  readonly text: string;
  readonly next?: string;
}

/** The owner's next step, with the record it is about where that opens. */
export interface FileNextStep {
  readonly text: string;
  /** The record's number or kind. */
  readonly label?: string;
  readonly route?: readonly string[];
  readonly queryParams?: Params;
}

export interface FileTab {
  readonly id: string;
  readonly label: string;
  readonly count?: number;
  readonly template: TemplateRef<unknown>;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/**
 * The page of one record file (Akte): header with number, state and
 * actions; the process bar of the record's stages; linked records on the
 * left; the timeline, the area's own tabs and the files in the middle; key
 * facts and the reasons a record is at risk or blocked on the right. Areas
 * supply only an adapter: stages, facts, links, extra tabs and actions.
 */
@Component({
  selector: 'erp-record-file',
  imports: [
    HlmAvatarImports,
    HlmBadge,
    HlmTabsImports,
    LucideArrowUpRight,
    LucideOctagonExclamationPoint,
    LucidePaperclip,
    LucideTriangleExclamationPoint,
    NgTemplateOutlet,
    PageHeading,
    ProcessStrip,
    RecordTimeline,
    RouterLink,
  ],
  template: `
    <erp-page-heading
      [forceTitle]="true"
      [title]="title()"
      [crumbs]="crumbs()"
      [subtitle]="subtitle()"
    >
      @if (status(); as state) {
        <span
          headingStatus
          hlmBadge
          variant="outline"
          class="h-7 rounded-md px-2.5 text-sm"
          [attr.data-severity]="state.severity"
          [class]="statusClass(state.severity)"
        >
          @if (state.severity === 'blocked') {
            <svg lucideOctagonExclamationPoint aria-hidden="true"></svg>
          } @else if (state.severity === 'at_risk') {
            <svg lucideTriangleExclamationPoint aria-hidden="true"></svg>
          }
          {{ state.label }}
        </span>
      }
      <ng-content select="[actions]" />
    </erp-page-heading>
    @if (stages().length) {
      <erp-process-strip
        [label]="processLabel()"
        [stages]="stages()"
        [current]="current()"
      />
    }
    <ng-content select="[notice]" />
    <div class="file">
      <aside class="links" [attr.aria-labelledby]="ids + 'links'">
        <section class="rounded-lg border bg-card p-4 text-card-foreground">
          <h2 class="mt-0 mb-3 text-base font-semibold" [id]="ids + 'links'">
            {{ linksTitle() || t()('recordLinks') }}
          </h2>
          @if (links().length) {
            <ul class="m-0 grid list-none gap-3 p-0">
              @for (link of links(); track link.key) {
                <li class="grid gap-0.5">
                  @if (link.route) {
                    <a
                      class="inline-flex items-center gap-1 font-mono text-sm font-semibold whitespace-nowrap"
                      [routerLink]="link.route"
                      [queryParams]="link.queryParams"
                      >{{ link.label }}
                      <svg
                        lucideArrowUpRight
                        class="size-4"
                        aria-hidden="true"
                      ></svg
                    ></a>
                  } @else {
                    <span class="font-mono text-sm font-semibold">{{
                      link.label
                    }}</span>
                  }
                  @if (link.detail) {
                    <span class="text-sm text-muted-foreground">{{
                      link.detail
                    }}</span>
                  }
                </li>
              }
            </ul>
          } @else {
            <p class="m-0 text-sm text-muted-foreground">
              {{ t()('recordNoLinks') }}
            </p>
          }
        </section>
      </aside>
      <section
        class="work min-w-0 rounded-lg border bg-card p-4 text-card-foreground"
        [attr.aria-label]="title()"
      >
        <div hlmTabs tab="timeline" class="gap-4">
          <div hlmTabsList variant="line" class="w-full justify-start border-b">
            <button
              hlmTabsTrigger="timeline"
              class="flex-none px-3 text-muted-foreground"
            >
              {{ t()('recordTimeline') }}
            </button>
            @for (tab of tabs(); track tab.id) {
              <button
                [hlmTabsTrigger]="tab.id"
                class="flex-none gap-2 px-3 text-muted-foreground"
              >
                {{ tab.label }}
                @if (tab.count !== undefined) {
                  <span hlmBadge variant="secondary" class="tabular-nums">{{
                    tab.count
                  }}</span>
                }
              </button>
            }
            <button
              hlmTabsTrigger="documents"
              class="flex-none gap-2 px-3 text-muted-foreground"
            >
              {{ t()('recordDocuments') }}
              <span hlmBadge variant="secondary" class="tabular-nums">{{
                documents().length
              }}</span>
            </button>
          </div>
          <div hlmTabsContent="timeline">
            @if (incomplete().length) {
              <p
                role="status"
                class="mt-0 mb-3 rounded-md border-s-3 border-warning bg-warning/10 px-3 py-2 text-sm"
              >
                {{ incompleteText() }}
              </p>
            }
            <erp-timeline
              [items]="items()"
              (attachment)="attachment.emit($event)"
            />
          </div>
          @for (tab of tabs(); track tab.id) {
            <div [hlmTabsContent]="tab.id">
              <ng-container *ngTemplateOutlet="tab.template" />
            </div>
          }
          <div hlmTabsContent="documents">
            @if (documents().length) {
              <ul class="m-0 grid list-none gap-2 p-0">
                @for (file of documents(); track $index) {
                  <li class="flex flex-wrap items-center gap-x-3 gap-y-1">
                    @if (file.href || file.documentId) {
                      <button
                        type="button"
                        class="inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 font-medium text-primary underline-offset-4 hover:underline"
                        (click)="attachment.emit(file)"
                      >
                        <svg
                          lucidePaperclip
                          class="size-4"
                          aria-hidden="true"
                        ></svg>
                        {{ file.name }}
                      </button>
                    } @else {
                      <span class="inline-flex items-center gap-1.5">
                        <svg
                          lucidePaperclip
                          class="size-4"
                          aria-hidden="true"
                        ></svg>
                        {{ file.name }}
                      </span>
                    }
                    <span class="text-sm text-muted-foreground">{{
                      file.entry
                    }}</span>
                  </li>
                }
              </ul>
            } @else {
              <p class="m-0 text-sm text-muted-foreground">
                {{ t()('recordNoDocuments') }}
              </p>
            }
          </div>
        </div>
      </section>
      <aside class="facts grid content-start gap-(--section-gap)">
        <section
          class="rounded-lg border bg-card p-4 text-card-foreground"
          [attr.aria-labelledby]="ids + 'facts'"
        >
          <h2 class="mt-0 mb-2 text-base font-semibold" [id]="ids + 'facts'">
            {{ factsTitle() || t()('recordFacts') }}
          </h2>
          <dl class="m-0 grid">
            @for (fact of facts(); track fact.label) {
              <div
                class="flex items-center justify-between gap-3 border-b py-2.5 last:border-b-0"
              >
                <dt class="text-sm text-muted-foreground">{{ fact.label }}</dt>
                <dd
                  class="m-0 inline-flex items-center gap-2 text-end tabular-nums"
                >
                  @if (fact.person) {
                    <span hlmAvatar size="sm" aria-hidden="true">
                      <span
                        hlmAvatarFallback
                        class="bg-primary/10 text-xs font-semibold text-primary"
                        >{{ initials(fact.value) }}</span
                      >
                    </span>
                  }
                  {{ fact.value }}
                </dd>
              </div>
            }
          </dl>
        </section>
        @if (hints().length) {
          @let blocked = hints()[0].severity === 'blocked';
          <section
            class="hint rounded-lg border p-4"
            [class.blocked]="blocked"
            [attr.aria-labelledby]="ids + 'hint'"
          >
            <h2
              class="mt-0 mb-2 flex items-center gap-2 text-base font-semibold"
              [id]="ids + 'hint'"
            >
              @if (blocked) {
                <svg
                  lucideOctagonExclamationPoint
                  class="size-5 text-destructive"
                  aria-hidden="true"
                ></svg>
              } @else {
                <svg
                  lucideTriangleExclamationPoint
                  class="size-5 text-warning"
                  aria-hidden="true"
                ></svg>
              }
              {{ t()(blocked ? 'recordHintBlocked' : 'recordHintAtRisk') }}
            </h2>
            @for (hint of hints(); track $index) {
              <p class="mt-0 mb-2">{{ hint.text }}</p>
            }
            @if (nextSteps().length) {
              <h3 class="mt-3 mb-1 text-sm font-semibold">
                {{ t()('recordNextStep') }}
              </h3>
              <ng-container *ngTemplateOutlet="steps" />
            }
          </section>
        } @else if (next(); as step) {
          <section
            class="rounded-lg border bg-card p-4 text-card-foreground"
            [attr.aria-labelledby]="ids + 'next'"
          >
            <h2 class="mt-0 mb-2 text-base font-semibold" [id]="ids + 'next'">
              {{ t()('recordNextStep') }}
            </h2>
            <ng-container *ngTemplateOutlet="steps" />
          </section>
        }
        <ng-template #steps>
          @if (next(); as step) {
            <p class="m-0">{{ step.text }}</p>
            @if (step.route) {
              <a
                class="mt-1.5 inline-flex items-center gap-1 text-sm font-semibold"
                [routerLink]="step.route"
                [queryParams]="step.queryParams"
                >{{ step.label }}
                <svg lucideArrowUpRight class="size-4" aria-hidden="true"></svg
              ></a>
            }
          } @else {
            @for (step of nextSteps(); track $index) {
              <p class="m-0">{{ step }}</p>
            }
          }
        </ng-template>
        <ng-content select="[facts]" />
      </aside>
    </div>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }
    .file {
      display: grid;
      gap: var(--section-gap);
      grid-template-columns: minmax(0, 1fr);
      align-items: start;
    }
    .work {
      order: -1;
    }
    @container (min-width: 52rem) {
      .file {
        grid-template-columns: minmax(0, 1fr) minmax(15rem, 20rem);
      }
      .links {
        grid-column: 2;
      }
      .work {
        grid-row: span 2;
      }
    }
    @container (min-width: 70rem) {
      .file {
        grid-template-columns: minmax(12rem, 15rem) minmax(0, 1fr) minmax(
            16rem,
            21rem
          );
      }
      .work {
        order: 0;
        grid-row: auto;
      }
      .links {
        grid-column: auto;
      }
    }
    .hint {
      border-color: color-mix(in srgb, var(--warning) 35%, transparent);
      background: color-mix(in srgb, var(--warning) 9%, var(--surface));
    }
    .hint.blocked {
      border-color: color-mix(in srgb, var(--error) 35%, transparent);
      background: color-mix(in srgb, var(--error) 7%, var(--surface));
    }
  `,
})
export class RecordFile {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly crumbs = input<readonly Crumb[]>([]);
  readonly status = input<{
    readonly label: string;
    readonly severity: StageSeverity | 'neutral';
  }>();
  readonly processLabel = input('');
  readonly stages = input<readonly ProcessStage[]>([]);
  readonly current = input('');
  readonly items = input.required<readonly TimelineItem[]>();
  /** Parts the owner could not read; their entries are missing. */
  readonly incomplete = input<readonly string[]>([]);
  readonly links = input<readonly FileLink[]>([]);
  readonly linksTitle = input<string>();
  readonly facts = input<readonly FileFact[]>([]);
  readonly factsTitle = input<string>();
  /** Most severe first. */
  readonly hints = input<readonly FileHint[]>([]);
  /** The owner's next step; without it the hints' own steps show. */
  readonly next = input<FileNextStep>();
  /** The area's own tabs, between the timeline and the files. */
  readonly tabs = input<readonly FileTab[]>([]);
  readonly attachment = output<TimelineAttachment>();
  protected readonly t = inject(Preferences).t;
  protected readonly ids = `record-file-${++files}-`;
  protected readonly initials = initials;

  protected readonly documents = computed(() =>
    this.items().flatMap((item) =>
      item.attachments.map((file) => ({ ...file, entry: item.title })),
    ),
  );
  protected readonly nextSteps = computed(() => {
    const next = this.next();
    return next
      ? [next.text]
      : [
          ...new Set(
            this.hints()
              .map((hint) => hint.next)
              .filter((step): step is string => !!step),
          ),
        ];
  });
  protected readonly incompleteText = computed(() =>
    this.t()('recordIncomplete').replace(
      '{parts}',
      this.incomplete().join(', '),
    ),
  );
  protected statusClass(severity: StageSeverity | 'neutral') {
    return severity === 'blocked'
      ? 'border-destructive/30 bg-destructive/10 text-destructive'
      : severity === 'at_risk'
        ? 'border-warning/40 bg-warning/10 text-warning'
        : severity === 'ok'
          ? 'border-success/40 bg-success/10 text-success'
          : 'bg-muted';
  }
}

let files = 0;
