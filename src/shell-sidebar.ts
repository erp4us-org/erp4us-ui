import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import { Component, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucidePanelLeftClose, LucidePanelLeftOpen } from '@lucide/angular';
import type { ModuleManifest } from './navigation';
import { Preferences } from './preferences';

/**
 * Layout preview B: one sidebar instead of the main and the module
 * navigation. Modules carry icons; the active module unfolds its sub-areas
 * below it as a text-only tree. Collapsed, the sidebar is an icon rail whose
 * modules show their sub-areas in a flyout on hover or keyboard focus. On a
 * phone the Menu button opens the same tree as a drawer.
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
    '[class.menu-open]': 'menuOpen()',
  },
  template: `
    <nav
      class="sidebar"
      [attr.aria-label]="t()('modules')"
      (keydown.escape)="menuToggle.emit(false)"
    >
      <div class="narrow-bar">
        <button
          type="button"
          class="menu-button"
          aria-controls="sidebar-modules"
          [attr.aria-expanded]="menuOpen()"
          (click)="menuToggle.emit(!menuOpen())"
        >
          {{ t()('shellMenu') }}
        </button>
        @if (current(); as module) {
          <span class="narrow-module">{{ t()(module.label) }}</span>
        }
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
      <ul id="sidebar-modules" class="modules" role="list">
        @for (module of modules(); track module.id) {
          @let active = current()?.id === module.id;
          @let entries = hasEntries(module);
          <li class="module" [class.active]="active">
            <a
              class="module-link"
              [routerLink]="module.route"
              [attr.aria-current]="active && !activeEntry() ? 'page' : null"
              [attr.title]="collapsed() && !entries ? t()(module.label) : null"
            >
              <span class="icon" aria-hidden="true"
                ><ng-container *ngComponentOutlet="module.icon"
              /></span>
              <span class="module-label">{{ t()(module.label) }}</span>
            </a>
            @if (entries) {
              @if (active) {
                <div class="tree">
                  <ng-container
                    *ngTemplateOutlet="groups; context: { $implicit: module }"
                  />
                </div>
              }
              @if (collapsed()) {
                <div
                  class="flyout"
                  role="group"
                  [attr.aria-label]="t()(module.label)"
                >
                  <p class="flyout-title">{{ t()(module.label) }}</p>
                  <ng-container
                    *ngTemplateOutlet="groups; context: { $implicit: module }"
                  />
                </div>
              }
            }
          </li>
        }
      </ul>
    </nav>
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
    .flyout {
      display: none;
    }

    /* Icon rail: labels and the inline tree give way to tooltips and flyouts. */
    :host(.collapsed) .module-link {
      justify-content: center;
    }
    :host(.collapsed) .module-label {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    :host(.collapsed) .tree {
      display: none;
    }
    :host(.collapsed) .active > .module-link {
      color: var(--accent);
      background: var(--accent-soft);
    }
    :host(.collapsed) .rail-toggle {
      align-self: center;
    }
    :host(.collapsed) .module:is(:hover, :focus-within) > .flyout {
      display: block;
    }
    .flyout {
      position: absolute;
      z-index: 20;
      inset-block-start: 0;
      inset-inline-start: calc(100% + var(--space-1));
      min-inline-size: 12rem;
      padding: var(--space-2);
      border: 1px solid var(--edge);
      border-radius: var(--radius);
      background: var(--surface);
      box-shadow: var(--elevation);
    }
    /* Bridge the gap so the pointer can move into the flyout. */
    .flyout::before {
      content: '';
      position: absolute;
      inset-block: 0;
      inset-inline-start: calc(-1 * var(--space-1) - 1px);
      inline-size: var(--space-1);
    }
    .flyout-title {
      margin: 0 0 var(--space-1);
      padding: var(--space-1) var(--space-3);
      font-size: 0.85rem;
      font-weight: 700;
      color: var(--ink);
    }

    /* Phone: the Menu button opens the same tree as a drawer. */
    @media (max-width: 760px) {
      :host {
        border-inline-end: 0;
        border-block-end: 1px solid var(--edge);
      }
      .sidebar {
        position: static;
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
      }
      .rail-toggle,
      .modules,
      .flyout,
      :host(.collapsed) .module:is(:hover, :focus-within) > .flyout {
        display: none;
      }
      :host(.menu-open) .modules {
        display: grid;
        margin-block-start: var(--space-2);
      }
      :host(.collapsed) .module-link {
        justify-content: start;
      }
      :host(.collapsed) .module-label {
        position: static;
        inline-size: auto;
        block-size: auto;
        overflow: visible;
        clip-path: none;
      }
      :host(.collapsed) .tree {
        display: block;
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

  protected hasEntries(module: ModuleManifest): boolean {
    return module.groups.some((group) => group.entries.length > 0);
  }
}
