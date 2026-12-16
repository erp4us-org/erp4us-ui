import { Component, inject } from '@angular/core';
import { LayoutPreview } from './layout-preview';

/**
 * Record page body: a slim task column beside the work on wide screens,
 * stacked above it on narrow ones (erp4us#512, process workspace reference).
 * Usage: `<erp-record-layout><erp-task-navigator aside … /> …work…</erp-record-layout>`.
 */
@Component({
  selector: 'erp-record-layout',
  host: { '[class.compact]': 'compact()' },
  template: `
    <div class="frame">
      <div class="aside"><ng-content select="[aside]" /></div>
      <div class="work"><ng-content /></div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }
    .frame {
      display: grid;
      gap: var(--section-gap);
    }
    .work {
      display: grid;
      /* An auto track would grow to a card's widest content on phones. */
      grid-template-columns: minmax(0, 1fr);
      gap: var(--section-gap);
      min-inline-size: 0;
      align-content: start;
    }
    .aside:empty {
      display: none;
    }
    @container (min-width: 56rem) {
      .frame {
        grid-template-columns: minmax(11rem, 14rem) minmax(0, 1fr);
        align-items: start;
      }
      .aside {
        position: sticky;
        inset-block-start: var(--space-4);
      }
    }
    /* Layout preview B: below 1100px the steps sit under the record header. */
    @media (max-width: 1099.98px) {
      :host(.compact) .frame {
        grid-template-columns: minmax(0, 1fr);
      }
      :host(.compact) .aside {
        position: static;
      }
    }
  `,
})
export class RecordLayout {
  protected readonly compact = inject(LayoutPreview).compact;
}

/**
 * Labelled record facts in a responsive grid of groups: two columns when the
 * work area is wide, one when it is narrow.
 */
@Component({
  selector: 'erp-fact-grid',
  template: `<div class="grid"><ng-content /></div>`,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }
    .grid {
      display: grid;
      gap: var(--section-gap);
      align-items: start;
    }
    @container (min-width: 44rem) {
      .grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
  `,
})
export class FactGrid {}
