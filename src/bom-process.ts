import { Component, computed, inject, input } from '@angular/core';
import type { Params } from '@angular/router';
import {
  LucideBoxes,
  LucideFileText,
  LucideList,
  LucideRoute,
} from '@lucide/angular';
import type { BomSubject } from './bom-analysis-api';
import { bomExplorerRoute } from './bom-explorer-api';
import { Preferences } from './preferences';
import { ProcessNavigator, type ProcessDestination } from './process-navigator';

@Component({
  selector: 'erp-bom-process',
  imports: [ProcessNavigator],
  template: `
    <erp-process-navigator
      [label]="t()('bomExplorer')"
      [destinations]="destinations()"
      [current]="current()"
    />
  `,
})
export class BomProcess {
  readonly subject = input.required<BomSubject>();
  readonly scope = input<Params>();
  readonly current = input.required<'revision' | 'structure' | 'usage'>();
  readonly released = input(true);
  protected readonly t = inject(Preferences).t;
  protected readonly destinations = computed(() => {
    const t = this.t();
    const { sku, revision } = this.subject();
    const queryParams = this.scope();
    const steps: ProcessDestination[] = [
      {
        id: 'list',
        label: t('bomDirectory'),
        icon: LucideList,
        route: [bomExplorerRoute],
        queryParams: { ...queryParams, sku },
      },
    ];
    if (revision) {
      steps.push({
        id: 'revision',
        label: t('bomRevision'),
        icon: LucideFileText,
        route: [bomExplorerRoute, sku, revision],
        queryParams,
      });
    }
    if (this.released()) {
      steps.push({
        id: 'structure',
        label: t('bomGrossStructure'),
        icon: LucideBoxes,
        route: revision
          ? [bomExplorerRoute, sku, revision, 'structure']
          : [bomExplorerRoute, 'explosion', sku],
        queryParams,
      });
    }
    steps.push({
      id: 'usage',
      label: t('bomWhereUsed'),
      icon: LucideRoute,
      route: [
        bomExplorerRoute,
        'where-used',
        sku,
        ...(revision ? [revision] : []),
      ],
      queryParams,
    });
    return steps;
  });
}
