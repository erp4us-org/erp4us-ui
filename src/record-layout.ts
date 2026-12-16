import { Component } from '@angular/core';

/**
 * Record page body: a slim task column beside the work when the content area
 * is wide, stacked under the record header when it is narrow (a container
 * query, so an open help panel or sidebar counts). On wide screens the steps
 * stay in view below the process bar while the work scrolls.
 * Usage: `<erp-record-layout><erp-task-navigator aside … /> …work…</erp-record-layout>`.
 */
@Component({
  selector: 'erp-record-layout',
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
      /* The steps stay in view below the sticky process bar while the work
         scrolls, so the column beside it never turns into empty space. */
      .aside {
        position: sticky;
        inset-block-start: calc(
          var(--sticky-process-height, 0px) + var(--space-3)
        );
        max-block-size: calc(
          100dvh - var(--sticky-process-height, 0px) - 10rem
        );
        overflow-y: auto;
      }
    }
  `,
})
export class RecordLayout {}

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
