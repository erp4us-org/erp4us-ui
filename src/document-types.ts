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

export const documentsRoute = '/documents';

// File formats of the Documents contract. `upload: false` marks a format the
// Workspace recognizes in owner responses but does not offer for upload yet.
export interface DocumentFormat {
  readonly mediaType: string;
  readonly label: Message;
  readonly extensions: readonly string[];
  readonly icon: Type<unknown>;
  readonly upload: boolean;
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
  // Native mail is accepted by Documents only from Backend erp4us#621
  // (PR #622). Enable upload when the pinned owner contract includes it.
  // Mail is never previewed: its content is untrusted and may be active.
  {
    mediaType: 'message/rfc822',
    label: 'documentTypeEml',
    extensions: ['.eml'],
    icon: LucideMail,
    upload: false,
    preview: null,
    mail: true,
  },
  {
    mediaType: 'application/vnd.ms-outlook',
    label: 'documentTypeMsg',
    extensions: ['.msg'],
    icon: LucideMail,
    upload: false,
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
// shipped owner read and attach decision in the pinned Documents contract
// and an integrated view in this Workspace. `owner-pending` kinds are named
// by Backend erp4us#621 (PR #622) but not yet part of the pinned contract.
// `no-owner` records have no Documents reference kind at all.
export type DocumentSubjectStatus = 'available' | 'owner-pending' | 'no-owner';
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
  {
    area: 'customer',
    label: 'documentSubjectCustomer',
    kind: 'partner',
    status: 'owner-pending',
    read: ['master-data.partner.read'],
    attach: ['master-data.partner.read', 'master-data.partner.details.write'],
  },
  {
    area: 'supplier',
    label: 'documentSubjectSupplier',
    kind: 'partner',
    status: 'owner-pending',
    read: ['master-data.partner.read'],
    attach: ['master-data.partner.read', 'master-data.partner.details.write'],
  },
  {
    area: 'sales-quotation',
    label: 'documentSubjectSalesQuotation',
    kind: 'sales-quotation',
    status: 'owner-pending',
    read: ['sales.quotation.read'],
    attach: ['sales.quotation.read', 'sales.quotation.draft.write'],
  },
  {
    area: 'sales-order',
    label: 'documentSubjectSalesOrder',
    kind: 'sales-order',
    status: 'owner-pending',
    read: ['sales.order.read'],
    attach: ['sales.order.read', 'sales.order.draft.create'],
  },
  {
    area: 'supplier-quotation',
    label: 'documentSubjectSupplierQuotation',
    kind: 'supplier-quotation',
    status: 'owner-pending',
    read: ['procurement.supplier-quote-draft.read'],
    attach: [
      'procurement.supplier-quote-draft.read',
      'procurement.supplier-quote-draft.write',
    ],
  },
  {
    area: 'purchase-order',
    label: 'documentSubjectPurchaseOrder',
    kind: 'purchase-order',
    status: 'owner-pending',
    read: ['procurement.purchase-order.read'],
    attach: [
      'procurement.purchase-order.read',
      'procurement.purchase-order.issue',
    ],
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

// Owner kinds without a single business area above, named by Documents.
const otherKinds: Record<string, Message> = {
  partner: 'documentSubjectPartner',
  'configured-supplier-quotation': 'documentSubjectSupplierQuotation',
  'stock-run-completion': 'documentSubjectStockRun',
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
