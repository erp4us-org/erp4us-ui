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
import { LucideCheck, LucideX } from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';

@Component({
  selector: 'erp-article-pim-review',
  imports: [LucideCheck, LucideX],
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
          <svg lucideCheck aria-hidden="true"></svg>{{ t()('pimConfirm') }}
        </button>
        <button type="button" (click)="cancel.emit()">
          <svg lucideX aria-hidden="true"></svg>{{ t()('cancel') }}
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
