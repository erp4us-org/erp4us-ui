import { Component, computed, inject, input } from '@angular/core';
import type { Params } from '@angular/router';
import type { BomSubject } from './bom-analysis-api';
import { bomExplorerRoute } from './bom-explorer-api';
import { Preferences } from './preferences';
import { RecordTabs, type RecordTab } from './page-tabs';

@Component({
  selector: 'erp-bom-process',
  imports: [RecordTabs],
  // Views of one BOM as text tabs; the directory is the breadcrumb above.
  template: `
    <erp-record-tabs
      [label]="t()('bomExplorer')"
      [tabs]="destinations()"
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
    const steps: RecordTab[] = [];
    if (revision) {
      steps.push({
        id: 'revision',
        label: t('bomRevision'),
        route: [bomExplorerRoute, sku, revision],
        queryParams,
      });
    }
    if (this.released()) {
      steps.push({
        id: 'structure',
        label: t('bomGrossStructure'),
        route: revision
          ? [bomExplorerRoute, sku, revision, 'structure']
          : [bomExplorerRoute, 'explosion', sku],
        queryParams,
      });
    }
    steps.push({
      id: 'usage',
      label: t('bomWhereUsed'),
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
