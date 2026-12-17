import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  type ElementRef,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucidePanelLeftClose, LucidePanelLeftOpen } from '@lucide/angular';
import type { ModuleManifest } from './navigation';
import { Preferences } from './preferences';

/**
 * The one sidebar: modules with their icons, and the active module's
 * sub-areas below it as a text-only tree. Collapsed, it is a 56 px icon rail
 * whose modules open their sub-areas in a popover (click, touch or keyboard;
 * Escape or a click outside closes it). On a phone the Menu button opens the
 * same tree in a modal drawer over the content.
 */
@Component({
  selector: 'erp-shell-sidebar',
  imports: [
    LucidePanelLeftClose,
    LucidePanelLeftOpen,
    NgComponentOutlet,
    NgTemplateOutlet,
    RouterLink,
  ],
  host: {
    '[class.collapsed]': 'collapsed()',
  },
  template: `
    <nav
      class="sidebar"
      [attr.aria-label]="t()('modules')"
      (keydown.escape)="menuToggle.emit(false)"
    >
      <div class="narrow-bar">
        <button
          #menuButton
          type="button"
          class="menu-button"
          aria-haspopup="dialog"
          aria-controls="sidebar-drawer"
          [attr.aria-expanded]="menuOpen()"
          (click)="menuToggle.emit(!menuOpen())"
        >
          {{ t()('shellMenu') }}
        </button>
        @if (current(); as module) {
          <span class="narrow-module">{{ t()(module.label) }}</span>
        }
        <ng-content />
      </div>
      @let railAction =
        t()(collapsed() ? 'shellExpandRail' : 'shellCollapseRail');
      <button
        type="button"
        class="rail-toggle"
        [attr.aria-label]="railAction"
        [attr.title]="railAction"
        (click)="railToggle.emit()"
      >
        @if (collapsed()) {
          <svg lucidePanelLeftOpen aria-hidden="true"></svg>
        } @else {
          <svg lucidePanelLeftClose aria-hidden="true"></svg>
        }
      </button>
      <ng-container
        *ngTemplateOutlet="
          moduleList;
          context: { rail: collapsed(), listId: 'sidebar-modules' }
        "
      />
      <!-- Phone: the same tree in a modal drawer over the content. -->
      <dialog
        #drawer
        id="sidebar-drawer"
        class="drawer"
        aria-labelledby="sidebar-drawer-title"
        (click)="drawerClick($event)"
        (close)="drawerClosed()"
      >
        <div class="drawer-body">
          <div class="drawer-heading">
            <h2 id="sidebar-drawer-title">{{ t()('shellMenu') }}</h2>
            <button type="button" autofocus (click)="menuToggle.emit(false)">
              {{ t()('shellClose') }}
            </button>
          </div>
          @if (menuOpen()) {
            <ng-container
              *ngTemplateOutlet="
                moduleList;
                context: { rail: false, listId: 'sidebar-drawer-modules' }
              "
            />
          }
        </div>
      </dialog>
    </nav>
    <ng-template #moduleList let-rail="rail" let-listId="listId">
      <ul class="modules" role="list" [attr.id]="listId">
        @for (module of modules(); track module.id) {
          @let active = current()?.id === module.id;
          @let entries = hasEntries(module);
          @let name = t()(module.label);
          <li
            class="module"
            [class.active]="active"
            [class.section-start]="
              !$first && module.section !== modules()[$index - 1]?.section
            "
          >
            @if (rail && entries) {
              <!-- Rail: the module opens its sub-areas in a popover. -->
              <button
                #invoker
                type="button"
                class="module-link"
                [attr.popovertarget]="'flyout-' + module.id"
                [attr.aria-expanded]="flyout() === module.id"
                [attr.aria-controls]="'flyout-' + module.id"
                [attr.aria-label]="name"
                [attr.title]="name"
              >
                <span class="icon" aria-hidden="true"
                  ><ng-container *ngComponentOutlet="module.icon"
                /></span>
              </button>
              <div
                class="flyout"
                popover="auto"
                role="group"
                [id]="'flyout-' + module.id"
                [attr.aria-label]="name"
                (toggle)="toggled($event, module.id, invoker)"
                (click)="leave($event)"
              >
                <a
                  class="flyout-title"
                  [routerLink]="module.route"
                  [attr.aria-current]="active && !activeEntry() ? 'page' : null"
                  >{{ name }}</a
                >
                <ng-container
                  *ngTemplateOutlet="groups; context: { $implicit: module }"
                />
              </div>
            } @else {
              <a
                class="module-link"
                [routerLink]="module.route"
                [attr.aria-current]="active && !activeEntry() ? 'page' : null"
                [attr.title]="rail ? name : null"
              >
                <span class="icon" aria-hidden="true"
                  ><ng-container *ngComponentOutlet="module.icon"
                /></span>
                <span class="module-label">{{ name }}</span>
              </a>
              @if (active && entries) {
                <div class="tree">
                  <ng-container
                    *ngTemplateOutlet="groups; context: { $implicit: module }"
                  />
                </div>
              }
            }
          </li>
        }
      </ul>
    </ng-template>
    <ng-template #groups let-module>
      @let single = module.groups.length === 1;
      @for (group of module.groups; track group.id) {
        @if (!single) {
          <p class="group-label">{{ t()(group.label) }}</p>
        }
        <ng-container
          *ngTemplateOutlet="tree; context: { $implicit: group.entries }"
        />
      }
    </ng-template>
    <ng-template #tree let-entries>
      <ul class="entries" role="list">
        @for (entry of entries; track entry.id) {
          <li>
            <a
              [routerLink]="entry.route"
              [class.selected]="entry.id === activeEntry()"
              [attr.aria-current]="entry.id === activeEntry() ? 'page' : null"
              >{{ t()(entry.label) }}</a
            >
            @if (entry.children?.length) {
              <ng-container
                *ngTemplateOutlet="tree; context: { $implicit: entry.children }"
              />
            }
          </li>
        }
      </ul>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      background: var(--nav);
      border-inline-end: 1px solid var(--edge);
      min-inline-size: 0;
    }
    .sidebar {
      position: sticky;
      inset-block-start: 0;
      /* The shell sets the scroll area's height, so a long tree scrolls. */
      max-block-size: var(--shell-scroll-height, none);
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      padding: var(--space-3) var(--space-2);
    }
    .narrow-bar {
      display: none;
    }
    .rail-toggle {
      align-self: start;
      margin-block-end: var(--space-1);
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .modules {
      display: grid;
      gap: 2px;
    }
    .module {
      position: relative;
    }
    .section-start {
      margin-block-start: var(--space-2);
      padding-block-start: var(--space-2);
      border-block-start: 1px solid var(--edge);
    }
    .module-link {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-block-size: var(--control);
      padding: var(--space-2);
      color: var(--muted);
      font-size: 0.85rem;
      text-decoration: none;
      border-radius: var(--radius-sm);
    }
    .icon {
      display: flex;
    }
    .icon svg {
      inline-size: 1.15rem;
      block-size: 1.15rem;
    }
    .module-link:hover,
    .entries a:hover {
      color: var(--accent);
      background: var(--accent-soft);
    }
    .active > .module-link {
      color: var(--ink);
      font-weight: 700;
    }
    .active > .module-link[aria-current] {
      color: var(--accent);
      background: var(--accent-soft);
    }
    .tree {
      margin-block: 2px var(--space-2);
    }
    .entries {
      display: grid;
      gap: 1px;
    }
    .entries .entries {
      padding-inline-start: var(--space-3);
    }
    .tree > .entries,
    .tree > .group-label {
      margin-inline-start: calc(1.15rem + var(--space-2));
      border-inline-start: 1px solid var(--edge);
    }
    .entries a {
      display: block;
      padding: 0.4rem var(--space-3);
      color: var(--muted);
      font-size: 0.85rem;
      text-decoration: none;
      border-radius: var(--radius-sm);
    }
    .entries a.selected {
      color: var(--accent);
      background: var(--accent-soft);
      font-weight: 700;
    }
    .group-label {
      margin: var(--space-2) 0 2px;
      padding-inline: var(--space-3);
      font-size: 0.72rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--muted);
    }
    /* Icon rail: labels give way to tooltips, the tree to popovers. */
    :host(.collapsed) .sidebar {
      align-items: center;
      padding-inline: var(--space-1);
    }
    :host(.collapsed) .modules {
      justify-items: center;
    }
    :host(.collapsed) .module-link {
      justify-content: center;
      inline-size: 2.5rem;
      padding: 0;
      border: 0;
      background: transparent;
    }
    :host(.collapsed) .module-label {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    :host(.collapsed) .active > .module-link,
    :host(.collapsed) .module-link[aria-expanded='true'] {
      color: var(--accent);
      background: var(--accent-soft);
    }
    :host(.collapsed) .rail-toggle {
      align-self: center;
    }
    .flyout {
      position: fixed;
      inset: auto;
      inset-block-start: var(--flyout-top, 0);
      inset-inline-start: var(--flyout-start, 0);
      margin: 0;
      min-inline-size: 13rem;
      max-inline-size: min(20rem, calc(100vw - 5rem));
      max-block-size: calc(100dvh - var(--flyout-top, 0px) - var(--space-3));
      overflow-y: auto;
      padding: var(--space-2);
      border: 1px solid var(--edge);
      border-radius: var(--radius);
      background: var(--surface);
      color: var(--ink);
      box-shadow: var(--elevation);
    }
    .flyout-title {
      display: block;
      margin: 0 0 var(--space-1);
      padding: 0.4rem var(--space-3);
      font-size: 0.85rem;
      font-weight: 700;
      color: var(--ink);
      text-decoration: none;
      border-radius: var(--radius-sm);
    }
    .flyout-title:hover {
      color: var(--accent);
      background: var(--accent-soft);
    }

    /* Phone: the Menu button opens the same tree in a modal drawer that
       overlays the content; the backdrop, Escape and Close dismiss it. */
    .drawer {
      inset: 0 auto 0 0;
      margin: 0;
      padding: 0;
      inline-size: min(20rem, calc(100vw - 3rem));
      max-inline-size: 100%;
      block-size: 100%;
      max-block-size: 100%;
      border: 0;
      border-inline-end: 1px solid var(--edge-strong);
      background: var(--nav);
      color: var(--ink);
      box-shadow: var(--elevation);
    }
    .drawer:dir(rtl) {
      inset: 0 0 0 auto;
    }
    .drawer::backdrop {
      background: color-mix(in srgb, var(--bg) 75%, transparent);
    }
    .drawer-body {
      display: grid;
      align-content: start;
      gap: var(--space-2);
      min-block-size: 100%;
      padding: var(--space-3);
    }
    .drawer-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }
    .drawer-heading h2 {
      margin: 0;
      font-size: 1rem;
    }
    .drawer-heading button {
      min-block-size: 44px;
    }

    /* Phone: the Menu button opens the same tree as a drawer. */
    @media (max-width: 760px) {
      :host {
        border-inline-end: 0;
        border-block-end: 1px solid var(--edge);
      }
      .sidebar {
        position: static;
        max-block-size: none;
        overflow: visible;
        padding: var(--space-2) var(--space-3);
      }
      .narrow-bar {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        min-inline-size: 0;
      }
      .menu-button {
        min-block-size: 44px;
      }
      .narrow-module {
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .rail-toggle,
      .sidebar > .modules {
        display: none;
      }
      .module-link,
      .entries a {
        min-block-size: 44px;
        display: flex;
        align-items: center;
      }
    }
  `,
})
export class ShellSidebar {
  readonly modules = input.required<readonly ModuleManifest[]>();
  readonly current = input<ModuleManifest>();
  readonly activeEntry = input<string>();
  readonly collapsed = input(false);
  readonly menuOpen = input(false);
  readonly railToggle = output<void>();
  readonly menuToggle = output<boolean>();
  protected readonly t = inject(Preferences).t;
  // The rail module whose popover is open.
  protected readonly flyout = signal<string | null>(null);
  private readonly drawer =
    viewChild.required<ElementRef<HTMLDialogElement>>('drawer');
  private readonly menuButton =
    viewChild.required<ElementRef<HTMLButtonElement>>('menuButton');

  constructor() {
    // The shell owns the open state (navigation closes the menu); the modal
    // drawer follows it. Opening moves focus to its Close button.
    effect(() => {
      const drawer = this.drawer().nativeElement;
      if (this.menuOpen() && !drawer.open) drawer.showModal();
      else if (!this.menuOpen() && drawer.open) drawer.close();
    });
  }

  // A click on the backdrop (the dialog box itself, outside its body) or on
  // a link closes the drawer; the link then navigates.
  protected drawerClick(event: MouseEvent) {
    const target = event.target as Element;
    if (target === event.currentTarget || target.closest('a'))
      this.drawer().nativeElement.close();
  }

  // However the drawer closed (Escape, backdrop, Close, a link or a
  // navigation), focus returns to the Menu button; a completed navigation
  // then moves it on to the new page as everywhere else.
  protected drawerClosed() {
    this.menuToggle.emit(false);
    this.menuButton().nativeElement.focus();
  }

  // Places an opened popover beside its rail button and moves focus into it,
  // so keyboard users continue in the sub-areas.
  protected toggled(event: Event, id: string, invoker: HTMLElement) {
    const popover = event.target as HTMLElement;
    if ((event as ToggleEvent).newState !== 'open') {
      if (this.flyout() === id) this.flyout.set(null);
      return;
    }
    this.flyout.set(id);
    const box = invoker.getBoundingClientRect();
    const rtl = getComputedStyle(invoker).direction === 'rtl';
    popover.style.setProperty('--flyout-top', `${Math.max(box.top, 8)}px`);
    popover.style.setProperty(
      '--flyout-start',
      `${(rtl ? innerWidth - box.left : box.right) + 6}px`,
    );
    popover.querySelector<HTMLElement>('a')?.focus();
  }

  // Following a link closes the popover.
  protected leave(event: Event) {
    if ((event.target as Element).closest('a'))
      (event.currentTarget as HTMLElement).hidePopover();
  }

  protected hasEntries(module: ModuleManifest): boolean {
    return module.groups.some((group) => group.entries.length > 0);
  }
}
