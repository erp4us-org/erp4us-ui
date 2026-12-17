import { Component, input } from '@angular/core';
import { HlmProgressImports } from '@spartan-ng/helm/progress';

/** Counts stay readable independently of the optional share of a known total. */
@Component({
  selector: 'erp-metric',
  imports: [HlmProgressImports],
  host: { '[attr.data-tone]': 'tone()' },
  template: `
    <span class="label">{{ label() }}</span>
    <strong>{{ value() }}</strong>
    @if (total(); as count) {
      <hlm-progress
        class="mt-1 h-1 rounded-full bg-border"
        aria-hidden="true"
        [value]="value()"
        [max]="count"
      >
        <hlm-progress-indicator
          class="rounded-full bg-(--bar) motion-reduce:transition-none"
        />
      </hlm-progress>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-1);
      text-align: start;
      min-inline-size: 0;
      inline-size: 100%;
      font-variant-numeric: tabular-nums;
      --bar: var(--accent);
    }
    :host([data-tone='success']) {
      --bar: var(--success);
    }
    :host([data-tone='warning']) {
      --bar: var(--warning);
    }
    :host([data-tone='error']) {
      --bar: var(--error);
    }
    :host([data-tone='neutral']) {
      --bar: var(--muted);
    }
    .label {
      color: var(--muted);
      font-size: 0.9rem;
      font-weight: 500;
      overflow-wrap: anywhere;
    }
    strong {
      font-size: var(--text-2xl);
      line-height: 1.2;
      font-weight: 600;
    }
  `,
})
export class Metric {
  readonly label = input.required<string>();
  readonly value = input.required<number>();
  readonly total = input<number>();
  readonly tone = input<'success' | 'warning' | 'error' | 'neutral' | 'info'>(
    'info',
  );
}
