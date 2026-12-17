import { ActionIcon } from './action-icon';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';

@Component({
  imports: [ActionIcon],
  selector: 'erp-article-pim-review',
  template: `
    <div class="card">
      <h3 #heading tabindex="-1">{{ t()(label()) }}</h3>
      <p>
        <bdi>{{ scope() }}</bdi>
      </p>
      <ul>
        @for (detail of details(); track $index) {
          <li>
            <bdi>{{ detail }}</bdi>
          </li>
        }
      </ul>
      <div class="actions">
        <button type="button" class="primary" (click)="confirm.emit()">
          <erp-action-icon action="confirm" />
          {{ t()('pimConfirm') }}
        </button>
        <button type="button" (click)="cancel.emit()">
          <erp-action-icon action="cancel" />
          {{ t()('cancel') }}
        </button>
      </div>
    </div>
  `,
  styles: `
    li {
      overflow-wrap: anywhere;
    }
  `,
})
export class ArticlePimReview {
  readonly label = input.required<Message>();
  readonly details = input.required<readonly string[]>();
  readonly confirm = output<void>();
  readonly cancel = output<void>();
  protected readonly t = inject(Preferences).t;
  private readonly heading =
    viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly api = inject(ArticleApi);
  protected readonly scope = computed(() => {
    const grant = this.api.grant();
    return grant ? this.api.scopeLabel(grant) : '';
  });

  constructor() {
    afterNextRender(() => this.heading().nativeElement.focus());
  }
}
