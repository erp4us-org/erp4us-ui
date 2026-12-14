import type { Type } from '@angular/core';
import {
  LucideBraces,
  LucideFile,
  LucideFileImage,
  LucideFileSpreadsheet,
  LucideFileText,
  LucideMail,
} from '@lucide/angular';
import type { Message } from './messages';

// File formats of the Documents contract. `upload: false` marks a format the
// Workspace recognizes in owner responses but does not offer for upload yet.
export interface DocumentFormat {
  readonly mediaType: string;
  readonly label: Message;
  readonly extensions: readonly string[];
  readonly icon: Type<unknown>;
  readonly upload: boolean;
  // A stricter owner limit than the general per-file limit, in bytes.
  readonly maxBytes?: number;
  // Rendering an owner-verified copy is safe only for inert formats.
  readonly preview: 'image' | 'text' | null;
  readonly mail?: true;
}

export const documentFormats: readonly DocumentFormat[] = [
  {
    mediaType: 'application/pdf',
    label: 'documentTypePdf',
    extensions: ['.pdf'],
    icon: LucideFileText,
    upload: true,
    preview: null,
  },
  {
    mediaType: 'image/png',
    label: 'documentTypePng',
    extensions: ['.png'],
    icon: LucideFileImage,
    upload: true,
    preview: 'image',
  },
  {
    mediaType: 'image/jpeg',
    label: 'documentTypeJpeg',
    extensions: ['.jpg', '.jpeg'],
    icon: LucideFileImage,
    upload: true,
    preview: 'image',
  },
  {
    mediaType: 'text/plain',
    label: 'documentTypeText',
    extensions: ['.txt'],
    icon: LucideFileText,
    upload: true,
    preview: 'text',
  },
  {
    mediaType: 'text/csv',
    label: 'documentTypeCsv',
    extensions: ['.csv'],
    icon: LucideFileSpreadsheet,
    upload: true,
    preview: 'text',
  },
  {
    mediaType: 'application/json',
    label: 'documentTypeJson',
    extensions: ['.json'],
    icon: LucideBraces,
    upload: true,
    preview: 'text',
  },
  // Native mail is stored as evidence (Documents 1.2.0, Backend erp4us#622).
  // Mail is never previewed: its content is untrusted and may be active.
  {
    mediaType: 'message/rfc822',
    label: 'documentTypeEml',
    extensions: ['.eml'],
    icon: LucideMail,
    upload: true,
    preview: null,
    mail: true,
  },
  {
    mediaType: 'application/vnd.ms-outlook',
    label: 'documentTypeMsg',
    extensions: ['.msg'],
    icon: LucideMail,
    upload: true,
    maxBytes: 4 * 1024 * 1024,
    preview: null,
    mail: true,
  },
];

const unknownFormat: DocumentFormat = {
  mediaType: '',
  label: 'documentTypeOther',
  extensions: [],
  icon: LucideFile,
  upload: false,
  preview: null,
};

export function documentFormat(mediaType: string): DocumentFormat {
  return (
    documentFormats.find((format) => format.mediaType === mediaType) ??
    unknownFormat
  );
}

// The owner verifies the declared type against the bytes; the browser's own
// guess (e.g. CSV as a spreadsheet type on Windows) is not used.
export function formatForFile(name: string): DocumentFormat | null {
  const lower = name.trim().toLowerCase();
  return (
    documentFormats.find((format) =>
      format.extensions.some((extension) => lower.endsWith(extension)),
    ) ?? null
  );
}

export const uploadAccept = documentFormats
  .filter((format) => format.upload)
  .flatMap((format) => [...format.extensions, format.mediaType])
  .join(',');

// Business records that can carry documents. `available` kinds have a
// scoped owner read and attach decision in Documents 1.2.0 (Backend
// erp4us#622); `route` names the Workspace page that reads the same record,
// where one exists. `no-owner` records have no Documents reference kind yet.
export type DocumentSubjectStatus = 'available' | 'no-owner';
export interface DocumentSubjectType {
  readonly area: string;
  readonly label: Message;
  readonly kind: string | null;
  readonly status: DocumentSubjectStatus;
  // Grants that let the owner allow reading and attaching; hints only.
  readonly read: readonly string[];
  readonly attach: readonly string[];
  readonly route?: (id: string) => readonly string[];
}

const partnerType = {
  kind: 'partner',
  status: 'available',
  read: ['master-data.partner.read'],
  attach: ['master-data.partner.read', 'master-data.partner.details.write'],
  route: (id: string) => ['/partners', id],
} as const;
const supplierQuoteType = {
  status: 'available',
  read: ['procurement.supplier-quote-draft.read'],
  attach: [
    'procurement.supplier-quote-draft.read',
    'procurement.supplier-quote-draft.write',
  ],
} as const;

export const documentSubjectTypes: readonly DocumentSubjectType[] = [
  {
    area: 'article',
    label: 'documentSubjectArticle',
    kind: 'article',
    status: 'available',
    read: ['master-data.article.read'],
    attach: ['master-data.article.read', 'master-data.article.rename'],
    route: (id) => ['/products', id],
  },
  // Customers and suppliers are both partners in Master Data.
  { area: 'customer', label: 'documentSubjectCustomer', ...partnerType },
  { area: 'supplier', label: 'documentSubjectSupplier', ...partnerType },
  {
    // No Workspace page reads a saved quotation yet.
    area: 'sales-quotation',
    label: 'documentSubjectSalesQuotation',
    kind: 'sales-quotation',
    status: 'available',
    read: ['sales.quotation.read'],
    attach: ['sales.quotation.read', 'sales.quotation.draft.write'],
  },
  {
    // Single-line orders only; partial orders have no Documents mapping.
    area: 'sales-order',
    label: 'documentSubjectSalesOrder',
    kind: 'sales-order',
    status: 'available',
    read: ['sales.order.read'],
    attach: ['sales.order.read', 'sales.order.draft.create'],
    route: (id) => ['/sales/orders', id],
  },
  {
    area: 'supplier-quotation',
    label: 'documentSubjectSupplierQuotation',
    kind: 'supplier-quotation',
    ...supplierQuoteType,
    route: (id) => ['/supplier-quote-drafts', id],
  },
  {
    // A separate owner namespace, even for the same draft UUID.
    area: 'configured-supplier-quotation',
    label: 'documentSubjectSupplierQuotation',
    kind: 'configured-supplier-quotation',
    ...supplierQuoteType,
  },
  {
    // v1 issued orders; exact-v2 orders have no Documents mapping.
    area: 'purchase-order',
    label: 'documentSubjectPurchaseOrder',
    kind: 'purchase-order',
    status: 'available',
    read: ['procurement.purchase-order.read'],
    attach: [
      'procurement.purchase-order.read',
      'procurement.purchase-order.issue',
    ],
    route: (id) => ['/purchase-orders', id],
  },
  {
    // Completed standalone whole-EA runs; measured runs have no mapping.
    area: 'stock-run',
    label: 'documentSubjectStockRun',
    kind: 'stock-run-completion',
    status: 'available',
    read: ['manufacturing.stock-run.read'],
    attach: [
      'manufacturing.stock-run.read',
      'manufacturing.stock-run.complete',
    ],
    route: (id) => ['/manufacturing/stock-runs', id],
  },
  {
    area: 'manufacturing-order',
    label: 'documentSubjectManufacturingOrder',
    kind: null,
    status: 'no-owner',
    read: [],
    attach: [],
  },
  {
    area: 'delivery-note',
    label: 'documentSubjectDeliveryNote',
    kind: null,
    status: 'no-owner',
    read: [],
    attach: [],
  },
  {
    area: 'invoice',
    label: 'documentSubjectInvoice',
    kind: null,
    status: 'no-owner',
    read: [],
    attach: [],
  },
  {
    area: 'service-order',
    label: 'documentSubjectServiceOrder',
    kind: null,
    status: 'no-owner',
    read: [],
    attach: [],
  },
];

// A partner reference does not say whether it is a customer or a supplier.
const otherKinds: Record<string, Message> = {
  partner: 'documentSubjectPartner',
};

export function subjectType(kind: string): DocumentSubjectType | undefined {
  return documentSubjectTypes.find(
    (type) => type.kind === kind && type.status === 'available',
  );
}

export function subjectLabel(kind: string): Message {
  return (
    (Object.hasOwn(otherKinds, kind) ? otherKinds[kind] : undefined) ??
    documentSubjectTypes.find((type) => type.kind === kind)?.label ??
    'documentSubjectOther'
  );
}
