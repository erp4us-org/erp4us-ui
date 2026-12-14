import { Component, computed, inject, input } from '@angular/core';
import { LucideInfo } from '@lucide/angular';
import type { Message } from './messages';
import { Preferences } from './preferences';

const terms = {
  sku: { label: 'sku', meaning: 'skuMeaning', example: 'skuExample' },
  articleId: {
    label: 'id',
    meaning: 'articleIdMeaning',
    example: 'articleIdExample',
  },
  stockUnit: {
    label: 'articleStockUnit',
    meaning: 'stockUnitMeaning',
    example: 'stockUnitExample',
  },
  purchaseUnit: {
    label: 'purchaseUnit',
    meaning: 'purchaseUnitMeaning',
    example: 'purchaseUnitExample',
  },
  priceBasis: {
    label: 'quoteBasis',
    meaning: 'priceBasisMeaning',
    example: 'priceBasisExample',
  },
  quoteCurrency: {
    label: 'quoteCurrency',
    meaning: 'quoteCurrencyMeaning',
    example: 'quoteCurrencyExample',
  },
  revision: {
    label: 'revision',
    meaning: 'revisionMeaning',
    example: 'revisionExample',
  },
  attributeDefinition: {
    label: 'classificationAttributeTerm',
    meaning: 'classificationAttributeMeaning',
    example: 'classificationAttributeExample',
  },
  articleClass: {
    label: 'classificationClassTerm',
    meaning: 'classificationClassMeaning',
    example: 'classificationClassExample',
  },
  articleAssignment: {
    label: 'classificationAssignmentTerm',
    meaning: 'classificationAssignmentMeaning',
    example: 'classificationAssignmentExample',
  },
  requiredOptional: {
    label: 'classificationRequiredOptional',
    meaning: 'classificationRequirementMeaning',
    example: 'classificationRequirementExample',
  },
  classificationHistory: {
    label: 'classificationHistoryTerm',
    meaning: 'classificationHistoryMeaning',
    example: 'classificationHistoryExample',
  },
  classificationBounds: {
    label: 'classificationBoundsTerm',
    meaning: 'classificationBoundsMeaning',
    example: 'classificationBoundsExample',
  },
  classificationMultiSelect: {
    label: 'classificationMultiSelect',
    meaning: 'classificationMultiSelectMeaning',
    example: 'classificationMultiSelectExample',
  },
  partnerRole: {
    label: 'partnerRole',
    meaning: 'partnerRoleMeaning',
    example: 'partnerRoleExample',
  },
  paymentDays: {
    label: 'paymentDays',
    meaning: 'paymentDaysMeaning',
    example: 'paymentDaysExample',
  },
  bom: {
    label: 'termBom',
    meaning: 'termBomMeaning',
    example: 'termBomExample',
  },
  effectivity: {
    label: 'bomEffectiveOn',
    meaning: 'termEffectivityMeaning',
    example: 'termEffectivityExample',
  },
  grossRequirement: {
    label: 'termGross',
    meaning: 'termGrossMeaning',
    example: 'termGrossExample',
  },
  reservation: {
    label: 'termReservation',
    meaning: 'termReservationMeaning',
    example: 'termReservationExample',
  },
  kanban: {
    label: 'termKanban',
    meaning: 'termKanbanMeaning',
    example: 'termKanbanExample',
  },
  location: {
    label: 'termLocation',
    meaning: 'termLocationMeaning',
    example: 'termLocationExample',
  },
  issuedOrder: {
    label: 'termIssuedOrder',
    meaning: 'termIssuedOrderMeaning',
    example: 'termIssuedOrderExample',
  },
  shortage: {
    label: 'termShortage',
    meaning: 'termShortageMeaning',
    example: 'termShortageExample',
  },
} as const satisfies Record<
  string,
  { label: Message; meaning: Message; example: Message }
>;

export type GlossaryTerm = keyof typeof terms;

let termCount = 0;

// A business term with its shared glossary explanation one click away.
@Component({
  selector: 'erp-term',
  imports: [LucideInfo],
  template: `<span class="term"
    >{{ t()(entry().label)
    }}<button
      type="button"
      class="term-info"
      [attr.popovertarget]="id"
      [attr.aria-label]="t()('termExplain') + ': ' + t()(entry().label)"
      [title]="t()('termExplain')"
    >
      <svg lucideInfo aria-hidden="true"></svg></button
    ><span [id]="id" popover class="term-popover"
      ><strong>{{ t()(entry().label) }}</strong>
      <span>{{ t()(entry().meaning) }}</span>
      <span class="example">{{ t()(entry().example) }}</span></span
    ></span
  >`,
  styles: `
    .term {
      display: inline-flex;
      align-items: center;
      gap: 0.15em;
      white-space: nowrap;
    }

    .term-info {
      display: inline-grid;
      place-items: center;
      min-block-size: 0;
      padding: 0.1em;
      border: 0;
      color: var(--muted);
      background: transparent;
      font: inherit;
    }

    .term-info:hover {
      color: var(--accent);
    }

    .term-info svg {
      inline-size: 0.85em;
      block-size: 0.85em;
    }

    .term-popover {
      max-inline-size: min(24rem, calc(100vw - 2rem));
      padding: var(--space-4);
      border: var(--border-width) solid var(--edge-strong);
      border-radius: var(--radius);
      color: var(--ink);
      background: var(--surface);
      box-shadow: var(--elevation);
      font-size: 0.9rem;
      font-weight: 400;
      text-align: start;
      white-space: normal;
    }

    .term-popover:popover-open {
      display: grid;
      gap: var(--space-2);
    }

    .example {
      color: var(--muted);
    }
  `,
})
export class Term {
  readonly term = input.required<GlossaryTerm>();
  protected readonly entry = computed(() => terms[this.term()]);
  protected readonly id = `erp-term-${++termCount}`;
  protected readonly t = inject(Preferences).t;
}

export const classificationGlossary = [
  'attributeDefinition',
  'articleClass',
  'articleAssignment',
  'requiredOptional',
  'classificationHistory',
  'classificationBounds',
  'classificationMultiSelect',
] as const satisfies readonly (keyof typeof terms)[];

@Component({
  selector: 'erp-master-data-glossary',
  template: `
    <h3>{{ t()('glossary') }}</h3>
    <dl>
      @for (term of entries(); track term) {
        <dt>{{ t()(terms[term].label) }}</dt>
        <dd>
          <p>{{ t()(terms[term].meaning) }}</p>
          <p>{{ t()(terms[term].example) }}</p>
        </dd>
      }
    </dl>
  `,
  styles: `
    dt {
      font-weight: 600;
      margin-block-start: var(--space-3);
    }
  `,
})
export class MasterDataGlossary {
  readonly entries = input.required<readonly (keyof typeof terms)[]>();
  protected readonly terms = terms;
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-partner-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('partnerGuideBrowse') }}</p>
    <p>{{ t()('partnerGuideSearchLimit') }}</p>
    <p>{{ t()('partnerGuideReturn') }}</p>
    <erp-master-data-glossary
      [entries]="['partnerRole', 'paymentDays', 'revision']"
    />
  `,
})
export class PartnerGuide {
  protected readonly t = inject(Preferences).t;
}
