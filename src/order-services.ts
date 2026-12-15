import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { LucideCheck } from '@lucide/angular';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import type { SalesOrder } from './sales-api';
import { markServiceDone, serviceDoneGrant } from './sales-order-command-api';
import { Feedback } from './ui';
import { Values } from './values';

const failures: Record<
  'denied' | 'missing' | 'refused' | 'unavailable',
  Message
> = {
  denied: 'serviceDoneDenied',
  missing: 'salesOrderMissing',
  refused: 'serviceDoneRefused',
  unavailable: 'serviceDoneFailed',
};

// The order's service lines (erp4us#684): hours sold, never reserved or
// shipped; someone marks each one done once the work is finished.
@Component({
  selector: 'erp-order-services',
  imports: [Feedback, HlmBadge, HlmButtonImports, HlmTableImports, LucideCheck],
  template: `
    <section
      class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere] @container"
      aria-labelledby="sales-order-services-heading"
    >
      <h2
        id="sales-order-services-heading"
        class="mt-0 mb-3 text-base font-semibold"
      >
        {{ t()('orderServices') }}
      </h2>
      <div
        hlmTableContainer
        tabindex="0"
        aria-labelledby="sales-order-services-heading"
      >
        <table hlmTable>
          <thead hlmTHead>
            <tr hlmTr>
              <th hlmTh scope="col">{{ t()('serviceName') }}</th>
              <th hlmTh scope="col" class="text-end">
                {{ t()('serviceHours') }}
              </th>
              <th hlmTh scope="col">{{ t()('serviceStatus') }}</th>
            </tr>
          </thead>
          <tbody hlmTBody>
            @for (row of rows(); track row.lineId) {
              <tr hlmTr>
                <th
                  scope="row"
                  class="p-2 text-start align-middle font-normal whitespace-normal"
                >
                  {{ row.name }}
                  <span class="block font-mono text-xs text-muted-foreground">{{
                    row.sku
                  }}</span>
                </th>
                <td hlmTd class="text-end tabular-nums">
                  {{ format().quantity(row.hours, 'H') }}
                </td>
                <td hlmTd class="whitespace-normal">
                  @if (row.done; as done) {
                    <span
                      hlmBadge
                      variant="outline"
                      class="border-primary/40 bg-primary/10 text-primary"
                      >{{ t()('serviceDone') }}</span
                    >
                    <span class="ms-2 text-sm text-muted-foreground">{{
                      format().instant(done.at)
                    }}</span>
                  } @else {
                    <span class="flex flex-wrap items-center gap-2">
                      <span hlmBadge variant="outline">{{
                        t()('serviceOpen')
                      }}</span>
                      @if (canMark()) {
                        <button
                          hlmBtn
                          size="sm"
                          variant="outline"
                          type="button"
                          [disabled]="!!busy()"
                          (click)="markDone(row.lineId)"
                          [attr.aria-label]="
                            t()('serviceMarkDone') + ': ' + row.name
                          "
                        >
                          <svg lucideCheck aria-hidden="true"></svg
                          >{{ t()('serviceMarkDone') }}
                        </button>
                      }
                    </span>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (failure(); as message) {
        <erp-feedback
          class="mt-3 block"
          tone="error"
          [message]="t()(message)"
        />
      }
    </section>
  `,
})
export class OrderServices {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly format = inject(Values).format;
  readonly order = input.required<{
    id: string;
    status: SalesOrder['status'];
    orderNumber?: string | null;
    lines: { id?: string; sku: string; name: string | null }[];
    fulfillment: SalesOrder['fulfillment'];
  }>();
  readonly changed = output<SalesOrder>();
  protected readonly busy = signal<string | null>(null);
  protected readonly failure = signal<Message | null>(null);
  private controller = new AbortController();

  protected readonly canMark = computed(
    () =>
      this.order().status === 'confirmed' &&
      (this.api.grant()?.permissions.includes(serviceDoneGrant) ?? false),
  );
  protected readonly rows = computed(() => {
    const order = this.order();
    return (order.fulfillment?.services ?? []).map((service) => {
      const line = order.lines.find((item) => item.id === service.lineId);
      return {
        ...service,
        name: line?.name ?? line?.sku ?? '',
        sku: line?.sku ?? '',
      };
    });
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.controller.abort());
  }

  protected async markDone(lineId: string) {
    if (this.busy() || !this.canMark()) return;
    const order = this.order();
    this.controller.abort();
    const controller = new AbortController();
    this.controller = controller;
    this.busy.set(lineId);
    this.failure.set(null);
    const result = await markServiceDone(
      order.id,
      lineId,
      order.orderNumber,
      this.api.requestHeaders(),
      controller.signal,
    );
    if (controller.signal.aborted) return;
    this.busy.set(null);
    if (result.kind === 'saved') this.changed.emit(result.order);
    else this.failure.set(failures[result.kind]);
  }
}
