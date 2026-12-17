import { Injectable, signal } from '@angular/core';

/** Re-read visible owner projections after an assistant confirmation. */
@Injectable({ providedIn: 'root' })
export class PurchaseOrderChanges {
  private readonly change = signal(0);
  readonly revision = this.change.asReadonly();

  refresh() {
    this.change.update((revision) => revision + 1);
  }
}
