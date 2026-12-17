import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  resource,
  untracked,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import {
  admissionRead,
  decodeAdmission,
  positivePieces,
  type AdmissionCommand,
} from './order-admission-api';
import {
  decodeFulfillmentEntry,
  fulfillmentJournalFragment,
  fulfillmentJournalRef,
  fulfillmentPath,
  readFulfillment,
  type Fulfillment,
  type FulfillmentCommand,
} from './partial-fulfillment-api';
import type { PartialOrder, PartialOrderLine } from './partial-order-api';
import {
  decodeReceiptPosting,
  receiptJournalFragment,
  transferPath,
} from './partial-replenishment-api';
import { PartialReplenishment } from './partial-replenishment';
import { PartialWarehousePicker } from './partial-warehouse-picker';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { RecordList, RecordCell } from './record-list';
import { Feedback, ListPanel, StatusLabel } from './ui';
import {
  decodeWarehouse,
  warehouseGrants,
  warehouseRequest,
  warehouseRoute,
  warehousesPath,
  type Warehouse,
  type WarehouseResult,
} from './warehouse-api';

type Review =
  | { kind: 'admit'; warehouse: Warehouse; command: AdmissionCommand }
  | { kind: 'posting'; id: string; command: FulfillmentCommand };
type Rows = ReadonlyMap<string, WarehouseResult<Fulfillment>>;
type Snapshot = {
  rows: Rows;
  busy?: boolean;
  notice?: Message;
  review?: Review;
  uncertain?: boolean;
  warehouse?: Warehouse;
  picker?: boolean;
  receipt?: boolean;
  journalLinks: {
    line: string;
    command: string;
    action: FulfillmentCommand['action'] | 'receipt';
  }[];
};
type Request = {
  headers: Record<string, string>;
  signal: AbortSignal;
  valid: () => boolean;
};

function entryMatches(
  entry: NonNullable<ReturnType<typeof decodeFulfillmentEntry>>,
  command: FulfillmentCommand,
  actor: string | undefined,
) {
  return (
    entry.actor === actor &&
    entry.intent.action === command.action &&
    entry.intent.expected_revision === command.expected_revision &&
    entry.intent.expected_warehouse_revision ===
      command.expected_warehouse_revision &&
    (command.action === 'allocate' ||
      (entry.intent.action === 'dispatch' &&
        entry.intent.pieces === command.pieces))
  );
}

@Component({
  selector: 'erp-partial-fulfillment',
  imports: [
    ActionIcon,
    DatePipe,
    Feedback,
    ListPanel,
    PartialReplenishment,
    PartialWarehousePicker,
    ReactiveFormsModule,
    RouterLink,
    StatusLabel,
    RecordList,
    RecordCell,
  ],
  templateUrl: './partial-fulfillment.html',
  styleUrl: './partial-fulfillment.css',
})
export class PartialFulfillment {
  readonly order = input.required<PartialOrder>();
  private readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  protected readonly t = inject(Preferences).t;
  protected positionValue(
    id: string,
    field: 'held' | 'shipped' | 'remaining' | 'backordered',
  ) {
    const row = this.state().rows.get(id);
    if (row?.kind !== 'ok') return null;
    const position = row.value.position;
    return field === 'remaining'
      ? +position.held + +position.backordered
      : +position[field];
  }
  protected readonly warehouseRoute = warehouseRoute;
  protected readonly fragmentFor = fulfillmentJournalFragment;
  protected readonly receiptFragment = receiptJournalFragment;
  protected readonly fragment = toSignal(this.route.fragment, {
    requireSync: true,
  });
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  private readonly reviewHeading =
    viewChild<ElementRef<HTMLHeadingElement>>('reviewHeading');
  private readonly lineHeading =
    viewChild<ElementRef<HTMLHeadingElement>>('lineHeading');
  private readonly journalHeading =
    viewChild<ElementRef<HTMLHeadingElement>>('journalHeading');

  private readonly access = computed(() => {
    const grant = this.api.grant();
    const order = this.order();
    return this.api.credentialStillCurrent() &&
      grant?.permissions.includes(admissionRead)
      ? {
          context: this.api.scopedContext(),
          headers: this.api.requestHeaders(),
          actor: this.api.actorId(),
          permissions: grant.permissions,
          order,
        }
      : null;
  });
  protected readonly headers = computed(() => this.access()?.headers ?? {});
  protected readonly canRead = computed(() => this.access() !== null);
  protected readonly canAdmit = computed(
    () => this.can('reserve') && this.can('layout'),
  );
  protected readonly canAllocate = computed(() => this.can('reserve'));
  protected readonly canDispatch = computed(() => this.can('settle'));
  protected readonly canReadLayout = computed(
    () => this.can('layout') || this.can('stock'),
  );
  protected readonly canReceive = computed(
    () =>
      this.can('transfer') &&
      this.can('journal') &&
      this.can('layout') &&
      this.can('stock'),
  );

  protected readonly selected = linkedSignal({
    source: this.access,
    computation: () => {
      const line = fulfillmentJournalRef(untracked(this.fragment))?.line;
      return (
        this.order().lines.find(({ id }) => id === line) ??
        this.order().lines[0]
      );
    },
  });
  protected readonly state = linkedSignal({
    source: this.access,
    computation: (): Snapshot => ({ rows: new Map(), journalLinks: [] }),
  });
  protected readonly quantity = new FormControl('', { nonNullable: true });
  private readonly amount = toSignal(this.quantity.valueChanges, {
    initialValue: '',
  });
  protected readonly position = computed(() => {
    const row = this.state().rows.get(this.selected().id);
    return row?.kind === 'ok' ? row.value : null;
  });
  protected readonly dispatchQuantity = computed(() => {
    const amount = this.amount();
    const held = this.position()?.position.held;
    return held && positivePieces(amount) && Number(amount) <= Number(held)
      ? amount
      : null;
  });
  private readonly lifetime = linkedSignal({
    source: this.access,
    computation: () => new AbortController(),
  });
  protected readonly journalRef = computed(() => {
    const target = fulfillmentJournalRef(this.fragment());
    const line = this.order().lines.find(({ id }) => id === target?.line);
    return line && target ? { ...target, line } : null;
  });
  protected readonly journal = resource({
    params: () => {
      const access = this.access();
      const ref = this.journalRef();
      return access && ref?.kind === 'fulfillment'
        ? { access, ref }
        : undefined;
    },
    loader: ({ params: { access, ref }, abortSignal }) =>
      warehouseRequest(
        `${fulfillmentPath({ order: access.order.id, line: ref.line.id })}/${ref.command}`,
        access.headers,
        abortSignal,
        (raw) => decodeFulfillmentEntry(raw, ref.command, ref.line.pieces),
      ),
  });
  private readonly receiptWarehouse = computed(() => {
    const ref = this.journalRef();
    const row = ref ? this.state().rows.get(ref.line.id) : undefined;
    return row?.kind === 'ok' ? row.value.admission.warehouse_id : null;
  });
  protected readonly receiptJournal = resource({
    params: () => {
      const access = this.access();
      const ref = this.journalRef();
      const warehouse = this.receiptWarehouse();
      const reference = access?.order.orderNumber;
      return access &&
        ref?.kind === 'replenishment' &&
        warehouse &&
        reference &&
        this.can('journal')
        ? { access, ref, warehouse, reference }
        : undefined;
    },
    loader: ({ params: { access, ref, warehouse, reference }, abortSignal }) =>
      warehouseRequest(
        `${transferPath(warehouse)}/${ref.command}`,
        access.headers,
        abortSignal,
        (raw) =>
          decodeReceiptPosting(
            raw,
            ref.command,
            ref.line,
            warehouse,
            reference,
          ),
      ),
  });
  protected readonly receiptJournalMessage = computed<Message | null>(() => {
    if (!this.can('journal')) return 'stockDenied';
    const ref = this.journalRef();
    const row = ref ? this.state().rows.get(ref.line.id) : undefined;
    if (!this.receiptWarehouse()) return this.evidenceMessage(row);
    if (this.receiptJournal.isLoading()) return 'busy';
    const posting = this.receiptJournal.value();
    if (posting?.kind === 'ok') return null;
    return posting?.kind === 'missing'
      ? 'partialEntryMissing'
      : this.evidenceMessage(posting);
  });

  constructor() {
    effect((onCleanup) => {
      const access = this.access();
      const controller = this.lifetime();
      onCleanup(() => controller.abort());
      untracked(() => {
        this.quantity.reset();
        if (access) void this.refresh();
      });
    });
    effect(() => this.reviewHeading()?.nativeElement.focus());
    effect(() => {
      if (this.journalRef()) this.journalHeading()?.nativeElement.focus();
    });
  }

  protected evidenceMessage(row?: WarehouseResult<Fulfillment>): Message {
    switch (row?.kind) {
      case 'missing':
        return row.status === 404 ? 'partialUnknown' : 'admissionUnsupported';
      case 'conflict':
        return 'partialOtherClaim';
      case 'denied':
        return 'stockDenied';
      case 'stale':
        return 'partialStale';
      case undefined:
        return this.canRead() ? 'busy' : 'stockDenied';
      default:
        return 'warehouseReadFailed';
    }
  }

  private can(grant: keyof typeof warehouseGrants) {
    return this.access()?.permissions.includes(warehouseGrants[grant]) ?? false;
  }

  protected select(line: PartialOrderLine) {
    if (this.state().busy || this.state().review || this.state().receipt)
      return;
    this.selected.set(line);
    this.update({
      receipt: false,
      picker: false,
      warehouse: undefined,
      notice: undefined,
    });
    this.setQuantity(this.position());
    this.lineHeading()?.nativeElement.focus();
  }

  protected chooseWarehouse(warehouse: Warehouse | null) {
    this.update({ warehouse: warehouse ?? undefined });
  }

  protected showPicker() {
    this.update({ picker: true });
  }

  protected showReceipt() {
    this.update({ receipt: true });
  }

  protected closeReceipt() {
    this.update({ receipt: false });
    this.lineHeading()?.nativeElement.focus();
    void this.refresh();
  }

  protected recordReceipt(command: string) {
    this.update({
      journalLinks: [
        ...this.state().journalLinks,
        { line: this.selected().id, command, action: 'receipt' },
      ],
    });
  }

  protected refresh() {
    return this.run(async (request) => {
      const review = this.state().review;
      if (review && this.state().uncertain) {
        await this.reconcile(review, this.selected(), request);
        return;
      }
      this.update({ notice: undefined, review: undefined, rows: new Map() });
      await this.readRows(request);
    });
  }

  protected reviewAdmission() {
    const warehouse = this.state().warehouse;
    const row = this.state().rows.get(this.selected().id);
    if (
      !warehouse ||
      !this.canAdmit() ||
      row?.kind !== 'missing' ||
      row.status !== 404
    )
      return;
    return this.run(async (request) => {
      const layout = await warehouseRequest(
        `${warehousesPath}/${warehouse.id}`,
        request.headers,
        request.signal,
        decodeWarehouse,
      );
      if (!request.valid()) return;
      if (
        layout.kind !== 'ok' ||
        layout.value.id !== warehouse.id ||
        !layout.value.active
      ) {
        this.update({
          notice:
            layout.kind === 'denied'
              ? 'stockDenied'
              : 'admissionWarehouseChanged',
        });
        return;
      }
      this.update({
        notice: undefined,
        review: {
          kind: 'admit',
          warehouse: layout.value,
          command: {
            warehouse_id: layout.value.id,
            expected_order_revision: this.order().revision,
            expected_warehouse_revision: layout.value.revision,
          },
        },
      });
    });
  }

  protected reviewPosting(action: FulfillmentCommand['action']) {
    const snapshot = this.position();
    const amount = this.dispatchQuantity();
    if (
      !snapshot ||
      (action === 'allocate'
        ? !this.canAllocate() || snapshot.position.backordered === '0'
        : !this.canDispatch() || !amount)
    )
      return;
    const revisions = {
      expected_revision: snapshot.position.revision,
      expected_warehouse_revision: snapshot.layout,
    };
    const command: FulfillmentCommand =
      action === 'dispatch' && amount
        ? { ...revisions, action, pieces: amount }
        : { ...revisions, action: 'allocate' };
    this.update({
      notice: undefined,
      review: { kind: 'posting', id: crypto.randomUUID(), command },
    });
  }

  protected cancel() {
    if (!this.state().busy && !this.state().uncertain) {
      this.lineHeading()?.nativeElement.focus();
      this.update({ review: undefined });
    }
  }

  protected submit() {
    const review = this.state().review;
    if (
      !review ||
      !(review.kind === 'admit'
        ? this.canAdmit()
        : review.command.action === 'allocate'
          ? this.canAllocate()
          : this.canDispatch())
    )
      return;
    return this.run(async (request) => {
      const line = this.selected();
      const key = { order: this.order().id, line: line.id };
      const path = fulfillmentPath(key);
      const write = { method: 'PUT' as const, body: review.command };
      const sent =
        review.kind === 'admit'
          ? await warehouseRequest(
              path,
              request.headers,
              request.signal,
              (raw) => decodeAdmission(raw, key),
              write,
            )
          : await warehouseRequest(
              `${path}/${review.id}`,
              request.headers,
              request.signal,
              (raw) => decodeFulfillmentEntry(raw, review.id, line.pieces),
              write,
            );
      if (request.valid())
        await this.reconcile(review, line, request, sent.kind);
    });
  }

  private async reconcile(
    review: Review,
    line: PartialOrderLine,
    request: Request,
    sent?: WarehouseResult<unknown>['kind'],
  ) {
    const key = { order: this.order().id, line: line.id };
    const snapshot = await readFulfillment(
      key,
      line,
      request.headers,
      request.signal,
    );
    if (!request.valid()) return;
    const entry =
      review.kind === 'posting'
        ? await warehouseRequest(
            `${fulfillmentPath(key)}/${review.id}`,
            request.headers,
            request.signal,
            (raw) => decodeFulfillmentEntry(raw, review.id, line.pieces),
          )
        : null;
    if (!request.valid()) return;
    const found =
      review.kind === 'admit'
        ? snapshot.kind === 'ok' &&
          snapshot.value.admission.warehouse_id === review.warehouse.id &&
          snapshot.value.admission.warehouse_revision ===
            review.warehouse.revision
        : entry?.kind === 'ok' &&
          entryMatches(entry.value, review.command, this.access()?.actor);
    if (found) {
      if (review.kind === 'posting')
        this.update({
          journalLinks: [
            ...this.state().journalLinks,
            {
              line: line.id,
              command: review.id,
              action: review.command.action,
            },
          ],
        });
      this.update({
        review: undefined,
        uncertain: false,
        notice: 'locatedRecorded',
        picker: false,
        warehouse: undefined,
      });
      await this.readRows(request);
      this.lineHeading()?.nativeElement.focus();
      return;
    }
    const rejected =
      sent === 'denied' ||
      sent === 'conflict' ||
      sent === 'invalid' ||
      sent === 'missing';
    const uncertain = this.state().uncertain || !rejected;
    const notice =
      sent === 'denied' ||
      snapshot.kind === 'denied' ||
      entry?.kind === 'denied'
        ? 'stockDenied'
        : uncertain
          ? 'admissionUncertain'
          : sent === 'missing'
            ? 'admissionUnsupported'
            : sent === 'invalid'
              ? 'warehouseInvalid'
              : 'partialStale';
    this.update({
      review: uncertain ? review : undefined,
      uncertain,
      notice,
      rows: new Map(this.state().rows).set(
        line.id,
        snapshot.kind === 'denied' ? snapshot : { kind: 'stale' },
      ),
    });
  }

  private async readRows(request: Request) {
    const order = this.order();
    const results = await Promise.all(
      order.lines.map(
        async (line) =>
          [
            line.id,
            await readFulfillment(
              { order: order.id, line: line.id },
              line,
              request.headers,
              request.signal,
            ),
          ] as const,
      ),
    );
    if (!request.valid()) return;
    this.update({ rows: new Map(results) });
    this.setQuantity(this.position());
  }

  private setQuantity(snapshot: Fulfillment | null) {
    const held = snapshot?.position.held;
    this.quantity.setValue(held && held !== '0' ? held : '');
  }

  private update(patch: Partial<Snapshot>) {
    this.state.update((state) => ({ ...state, ...patch }));
  }

  private async run(task: (request: Request) => Promise<void>) {
    const access = this.access();
    const signal = this.lifetime().signal;
    const valid = () =>
      !signal.aborted &&
      this.access() === access &&
      this.api.credentialStillCurrent();
    if (!access || !valid() || this.state().busy) return;
    this.update({ busy: true });
    try {
      await task({ headers: access.headers, signal, valid });
    } finally {
      if (valid()) this.update({ busy: false });
    }
  }
}
