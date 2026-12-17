import { Component } from '@angular/core';

/**
 * Record page body: a slim task column beside the work when the content area
 * is wide, stacked under the record header when it is narrow (a container
 * query, so an open help panel or sidebar counts). The steps scroll with
 * the work; only the horizontal process bar stays in view.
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
      grid-template-columns: minmax(0, 1fr);
      gap: var(--section-gap);
    }
    .aside {
      min-inline-size: 0;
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
