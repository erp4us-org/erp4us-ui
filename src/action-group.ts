import { BreakpointObserver } from '@angular/cdk/layout';
import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  contentChild,
  inject,
  TemplateRef,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { HlmButton } from '@spartan-ng/helm/button';
import { ActionIcon } from './action-icon';
import { Preferences } from './preferences';

let nextGroup = 0;

/** Project the primary command directly. Keep each secondary command in
 * exactly one place, even when switching between phone and desktop. */
@Component({
  selector: 'erp-action-group',
  imports: [ActionIcon, HlmButton, NgTemplateOutlet],
  template: `
    <ng-content />
    @if (!phone() && secondary(); as commands) {
      <ng-container [ngTemplateOutlet]="commands" />
    }
    @if (more() || (phone() && secondary())) {
      <button
        #trigger
        hlmBtn
        variant="outline"
        size="icon-sm"
        type="button"
        class="icon-button"
        [attr.popovertarget]="id"
        [attr.aria-label]="t()('moreActions')"
        [title]="t()('moreActions')"
      >
        <erp-action-icon action="more" />
      </button>
      <div
        #panel
        [id]="id"
        role="group"
        [attr.aria-label]="t()('moreActions')"
        popover="auto"
        (toggle)="position(panel, trigger)"
        (click)="follow($event, panel)"
        (focusout)="leave($event, panel, trigger)"
      >
        @if (phone() && secondary(); as commands) {
          <ng-container [ngTemplateOutlet]="commands" />
        }
        <ng-container [ngTemplateOutlet]="more() ?? null" />
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-2);
      max-inline-size: 100%;
    }
    [popover] {
      position: fixed;
      inset: auto;
      margin: 0;
      padding: var(--space-1);
      inline-size: max-content;
      max-inline-size: min(22rem, calc(100vw - 1rem));
      max-block-size: calc(100dvh - 1rem);
      overflow: auto;
      background: var(--surface);
      color: var(--ink);
      border: var(--border-width) solid var(--edge-strong);
      border-radius: var(--radius);
      box-shadow: 0 0.4rem 1rem rgb(0 0 0 / 16%);
    }
    [popover]:popover-open {
      display: grid;
    }
    [popover] ::ng-deep :is(a, button) {
      justify-content: flex-start;
      height: auto;
      min-block-size: var(--action-height);
      padding: var(--space-2) var(--space-3);
      white-space: normal;
      text-align: start;
      color: var(--ink);
      background: transparent;
      border-color: transparent;
      box-shadow: none;
    }
    [popover] ::ng-deep :is(a, button):is(:hover, :focus-visible) {
      background: var(--accent-soft);
    }
    @media (max-width: 760px) {
      :host ::ng-deep :is(a, button) {
        min-block-size: 44px;
        min-inline-size: 44px;
      }
    }
  `,
})
export class ActionGroup {
  private readonly viewport = toSignal(
    inject(BreakpointObserver).observe('(max-width: 760px)'),
    { requireSync: true },
  );
  protected readonly phone = computed(() => this.viewport().matches);
  protected readonly t = inject(Preferences).t;
  protected readonly id = `record-actions-${++nextGroup}`;
  protected readonly secondary =
    contentChild<TemplateRef<unknown>>('secondary');
  protected readonly more = contentChild<TemplateRef<unknown>>('more');

  protected position(panel: HTMLElement, trigger: HTMLElement) {
    if (!panel.matches(':popover-open')) return;
    const box = trigger.getBoundingClientRect();
    const gap = 6;
    const left = Math.min(
      box.right - panel.offsetWidth,
      innerWidth - panel.offsetWidth - gap,
    );
    const top =
      box.bottom + gap + panel.offsetHeight <= innerHeight
        ? box.bottom + gap
        : box.top - panel.offsetHeight - gap;
    panel.style.left = `${Math.max(gap, left)}px`;
    panel.style.top = `${Math.max(gap, top)}px`;
    panel
      .querySelector<HTMLElement>('a[href],button:enabled')
      ?.focus({ preventScroll: true });
  }

  protected follow(event: Event, panel: HTMLElement) {
    if ((event.target as Element).closest('a[href],button:enabled'))
      panel.hidePopover();
  }

  protected leave(event: FocusEvent, panel: HTMLElement, trigger: HTMLElement) {
    if (
      event.relatedTarget instanceof Node &&
      event.relatedTarget !== trigger &&
      !panel.contains(event.relatedTarget)
    )
      panel.hidePopover();
  }
}
