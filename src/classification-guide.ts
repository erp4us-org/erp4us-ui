import { Component, inject } from '@angular/core';
import {
  classificationGlossary,
  MasterDataGlossary,
} from './master-data-glossary';
import { Preferences } from './preferences';

@Component({
  selector: 'erp-classification-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('classificationBrowseHelp') }}</p>
    <h3>{{ t()('attributeCreate') }}</h3>
    <p>{{ t()('classificationAuthorHelp') }}</p>
    <h3>{{ t()('classCompose') }}</h3>
    <p>{{ t()('classificationComposeHelp') }}</p>
    <h3>{{ t()('findArticlesByClassification') }}</h3>
    <p>{{ t()('classificationFilterHelp') }}</p>
    <erp-master-data-glossary [entries]="entries" />
  `,
})
export class ClassificationGuide {
  protected readonly entries = [...classificationGlossary, 'sku'] as const;
  protected readonly t = inject(Preferences).t;
}
