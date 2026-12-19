import { Component, input } from '@angular/core';
import {
  LucideCircleCheck,
  LucideInfo,
  LucideOctagonX,
  LucideTriangleAlert,
} from '@lucide/angular';

/**
 * One severity vocabulary for toasts, page alerts and notifications. The
 * icons match the spartan toaster's, the colours the status words.
 */
export type Severity = 'info' | 'success' | 'warning' | 'error';

export const severityText: Record<Severity, string> = {
  info: 'text-info',
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-destructive',
};

/** Classes for a spartan `hlmAlert` of the given severity. */
export const severityAlert: Record<Severity, string> = {
  info: 'border-info/40 bg-info/5 *:[svg]:text-info',
  success: 'border-success/40 bg-success/5 *:[svg]:text-success',
  warning: 'border-warning/40 bg-warning/10 *:[svg]:text-warning',
  error: 'border-destructive/40 bg-destructive/5 *:[svg]:text-destructive',
};

@Component({
  selector: 'erp-severity-icon',
  imports: [LucideCircleCheck, LucideInfo, LucideOctagonX, LucideTriangleAlert],
  host: { class: 'contents' },
  template: `@switch (severity()) {
    @case ('success') {
      <svg lucideCircleCheck aria-hidden="true" [class]="color()"></svg>
    }
    @case ('warning') {
      <svg lucideTriangleAlert aria-hidden="true" [class]="color()"></svg>
    }
    @case ('error') {
      <svg lucideOctagonX aria-hidden="true" [class]="color()"></svg>
    }
    @default {
      <svg lucideInfo aria-hidden="true" [class]="color()"></svg>
    }
  }`,
})
export class SeverityIcon {
  readonly severity = input.required<Severity>();
  protected color() {
    return severityText[this.severity()];
  }
}

/** The toaster's look: our surface tokens, the severity colour on the icon. */
export const toasterStyle: Record<string, string> = {
  '--normal-bg': 'var(--surface)',
  '--normal-text': 'var(--ink)',
  '--normal-border': 'var(--edge-strong)',
  '--border-radius': 'var(--radius-lg)',
};
export const toastOptions = {
  classes: {
    success: '[&_[data-icon]]:text-success',
    info: '[&_[data-icon]]:text-info',
    warning: '[&_[data-icon]]:text-warning',
    error: '[&_[data-icon]]:text-destructive',
  },
};
