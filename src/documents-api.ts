import { actorName } from './actor-name';
import { isArticleId, type Article } from './article-api';
import { pimRequest } from './article-pim-editor';
import {
  articleSearchEvidence,
  decodeArticleMatches,
} from './article-search-api';
import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';

// Client for the Documents owner contract (documents-v1.yaml). Every call
// carries the verified scope headers; Documents checks each reference with
// its owner, so nothing here decides who may see or change a document.
export const documentsRoot = '/v1/documents';
// Workspace route of the central overview; kept here, free of components, for
// shared link checks.
export const documentsRoute = '/documents';
export const documentPageSize = 25;
export const documentHistoryLimit = 1000;
export const documentByteLimit = 64 * 1024 * 1024;
export const documentTitleLimit = 200;
export const documentDescriptionLimit = 2000;
export const documentReferenceLimit = 10;
export const documentGrants = {
  read: 'documents.document.read',
  directory: 'documents.directory.read',
  download: 'documents.version.read',
  upload: 'documents.upload',
  metadata: 'documents.metadata.write',
  link: 'documents.link.write',
  audit: 'documents.audit.read',
} as const;
// Kept for the existing Article integration.
export const documentReadGrant = documentGrants.read;
export const documentDownloadGrant = documentGrants.download;
export const documentUploadGrant = documentGrants.upload;

type Headers = Record<string, string>;
export type DocumentsResult<T> =
  { ok: true; value: T } | { ok: false; status: number };

// A business record as Documents names it: the owner's kind and record UUID.
export interface DocumentSubject {
  readonly kind: string;
  readonly id: string;
}
export interface DocumentFile {
  version: number;
  file_name: string;
  media_type: string;
  size_bytes: number;
}
export interface DocumentReference {
  kind: string;
  id: string;
  linked_at: string;
}
// Who released the current version and when (Documents 1.7); null on older
// documents and owners.
export interface CurrentRelease {
  at: string | null;
  by: string | null;
  byName: string | null;
}
export interface DocumentRecord {
  document_id: string;
  title: string;
  description: string | null;
  category: string | null;
  revision: number;
  current: DocumentFile;
  released?: CurrentRelease;
  references: DocumentReference[];
  created_at: string;
  updated_at: string;
}
export type DocumentVersion = DocumentFile & {
  document_id: string;
  sha256: string;
  released_at: string;
  released_by: string | null;
  released_by_name?: string | null;
};
export interface DocumentPage {
  items: DocumentRecord[];
  nextCursor: string | null;
}
export interface DocumentCategory {
  code: string;
  name: string;
  description: string | null;
}
export interface DocumentAuditEntry {
  at: string;
  actor_id: string;
  action: string;
  outcome: string;
  reason: string | null;
  version: number | null;
}
export interface DocumentAuditPage {
  items: DocumentAuditEntry[];
  nextCursor: string | null;
}
export const documentSorts = [
  'updated_desc',
  'created_desc',
  'title_asc',
  'title_desc',
] as const;
export type DocumentSort = (typeof documentSorts)[number];
export interface DocumentFilters {
  subject?: DocumentSubject;
  q?: string;
  category?: string;
  mediaType?: string;
  sort?: DocumentSort;
}
export type UploadDeclaration = {
  command_id: string;
  file_name: string;
  media_type: string;
  size_bytes: number;
  sha256: string;
} & (
  | {
      document: {
        title: string;
        description?: string;
        category?: string;
        references: DocumentSubject[];
      };
    }
  | { document_id: string; expected_version: number }
);
const uploadStates = [
  'staged',
  'stored',
  'released',
  'rejected',
  'expired',
] as const;
export type UploadReceipt = {
  id: string;
  documentId: string;
  state: (typeof uploadStates)[number];
  expiresAt: number;
};
export interface Released {
  document: DocumentRecord;
  version: DocumentVersion;
}
export interface MetadataChange {
  title?: string;
  description?: string;
  category?: string;
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid Documents response');
  return value as Record<string, unknown>;
}

function id(value: unknown): value is string {
  return typeof value === 'string' && isArticleId(value);
}

function integer(
  value: unknown,
  min: number,
  max = Number.MAX_SAFE_INTEGER,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= min &&
    value <= max
  );
}

function checksum(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

function date(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 35 &&
    Number.isFinite(Date.parse(value))
  );
}

function boundedText(value: unknown, limit: number): value is string {
  return (
    typeof value === 'string' && !!value.trim() && [...value].length <= limit
  );
}

function nullableText(value: unknown, limit: number): string | null {
  if (value === null) return null;
  if (!boundedText(value, limit)) throw new Error('Invalid document text');
  return value;
}

export function validEntityKind(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(value);
}

export function validCategoryCode(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(value);
}

// Media types are owner-defined; unknown ones are shown generically rather
// than hiding the whole page.
export function validMediaType(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 100 &&
    /^[a-z0-9][a-z0-9.+-]*\/[a-z0-9][a-z0-9.+-]*$/.test(value)
  );
}

// The owner's text rule: trimmed, printable, no bidirectional overrides.
export function validDocumentText(
  value: string,
  limit: number,
  multiline = false,
): boolean {
  const text = value.trim();
  return (
    !!text &&
    [...text].length <= limit &&
    !(multiline ? /[^\P{Cc}\n]/u : /\p{Cc}/u).test(text) &&
    !/[‪-‮⁦-⁩]/u.test(text)
  );
}

export function validFileName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    validDocumentText(value, 120) &&
    value.trim() === value &&
    value !== '.' &&
    value !== '..' &&
    !/[/\\"]/u.test(value)
  );
}

// Text search matches word prefixes and needs a letter or digit.
export function validDocumentQuery(value: string): boolean {
  const text = value.trim();
  return (
    [...text].length <= 200 &&
    !/\p{Cc}/u.test(text) &&
    /[\p{L}\p{N}]/u.test(text)
  );
}

function documentFile(value: unknown): DocumentFile {
  const { version, file_name, media_type, size_bytes } = object(value);
  if (
    !integer(version, 1) ||
    !validFileName(file_name) ||
    !validMediaType(media_type) ||
    !integer(size_bytes, 1, documentByteLimit)
  )
    throw new Error('Invalid document file');
  return { version, file_name, media_type, size_bytes };
}

function currentRelease(value: unknown): CurrentRelease {
  const { released_at, released_by, released_by_name } = object(value);
  return {
    at: date(released_at) ? released_at : null,
    by: id(released_by) ? released_by.toLowerCase() : null,
    byName: actorName(released_by_name),
  };
}

function reference(value: unknown): DocumentReference {
  const { kind, id: entity, linked_at } = object(value);
  if (!validEntityKind(kind) || !id(entity) || !date(linked_at))
    throw new Error('Invalid document reference');
  return { kind, id: entity.toLowerCase(), linked_at };
}

export function sameSubject(
  left: Pick<DocumentSubject, 'kind' | 'id'>,
  right: Pick<DocumentSubject, 'kind' | 'id'>,
): boolean {
  return (
    left.kind === right.kind && left.id.toLowerCase() === right.id.toLowerCase()
  );
}

function documentRecord(
  value: unknown,
  subject?: DocumentSubject,
  documentId?: string,
): DocumentRecord {
  const raw = object(value);
  const {
    document_id,
    title,
    description,
    category,
    revision,
    references,
    created_at,
    updated_at,
  } = raw;
  if (
    !id(document_id) ||
    (documentId && documentId !== document_id) ||
    !boundedText(title, documentTitleLimit) ||
    !integer(revision, 1) ||
    !date(created_at) ||
    !date(updated_at) ||
    (category !== null && !validCategoryCode(category)) ||
    !Array.isArray(references) ||
    !references.length ||
    references.length > documentReferenceLimit
  )
    throw new Error('Invalid document');
  const linked = references.map(reference);
  if (subject && !linked.some((entry) => sameSubject(entry, subject)))
    throw new Error('Document is outside the selected record');
  return {
    document_id,
    title,
    description: nullableText(description, documentDescriptionLimit),
    category,
    revision,
    current: documentFile(raw['current']),
    released: currentRelease(raw['current']),
    references: linked,
    created_at,
    updated_at,
  };
}

function documentVersion(value: unknown, documentId: string): DocumentVersion {
  const { document_id, sha256, released_at, released_by, released_by_name } =
    object(value);
  if (
    document_id !== documentId ||
    !checksum(sha256) ||
    !date(released_at) ||
    (released_by !== undefined && !id(released_by))
  )
    throw new Error('Invalid document version');
  return {
    ...documentFile(value),
    document_id,
    sha256,
    released_at,
    released_by: released_by ?? null,
    released_by_name: actorName(released_by_name),
  };
}

function cursorValue(value: unknown, previous?: string): string | null {
  if (
    value !== null &&
    (typeof value !== 'string' ||
      !value ||
      value.length > 1024 ||
      value === previous)
  )
    throw new Error('Invalid cursor');
  return value;
}

function expectedVersion(declaration: UploadDeclaration) {
  return 'expected_version' in declaration ? declaration.expected_version : 0;
}

function uploadReceipt(
  value: unknown,
  declaration: UploadDeclaration,
  previous?: UploadReceipt,
): UploadReceipt {
  const {
    upload_id,
    document_id,
    state,
    expected_version,
    file_name,
    media_type,
    size_bytes,
    sha256,
    content_path,
    expires_at,
    version,
  } = object(value);
  const matchedState = uploadStates.find((choice) => choice === state);
  if (
    !id(upload_id) ||
    !id(document_id) ||
    !matchedState ||
    !date(expires_at) ||
    (previous &&
      (previous.id !== upload_id || previous.documentId !== document_id)) ||
    ('document_id' in declaration && declaration.document_id !== document_id) ||
    expected_version !== expectedVersion(declaration) ||
    file_name !== declaration.file_name ||
    media_type !== declaration.media_type ||
    size_bytes !== declaration.size_bytes ||
    sha256 !== declaration.sha256 ||
    content_path !== `${documentsRoot}/uploads/${upload_id}/content` ||
    version !==
      (matchedState === 'released' ? expectedVersion(declaration) + 1 : null)
  )
    throw new Error('Upload receipt differs from the declaration');
  return {
    id: upload_id,
    documentId: document_id,
    state: matchedState,
    expiresAt: Date.parse(expires_at),
  };
}

function failed(status: number, contentType: string | null, body: unknown) {
  // Documents describes a missing record with a problem detail. A 404 without
  // one is a missing route: the owner is not reachable here, not that the
  // record is missing. Since every owner error is problem+json (erp4us#646),
  // the media type alone no longer tells the two apart.
  const missingRecord =
    contentType?.split(';')[0]?.trim() === 'application/problem+json' &&
    typeof body === 'object' &&
    body !== null &&
    typeof (body as { detail?: unknown }).detail === 'string';
  return {
    ok: false as const,
    status: status === 404 && !missingRecord ? 0 : status,
  };
}

async function problemBody(response: Response): Promise<unknown> {
  if (response.status !== 404) {
    void response.body?.cancel().catch(() => undefined);
    return null;
  }
  return readBoundedJson(response, 1024).catch(() => null);
}

function parsedProblem(text: string): unknown {
  try {
    return text.length <= 1024 ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

async function json<T>(
  path: string,
  options: RequestInit,
  statuses: readonly number[],
  decode: (body: unknown) => T,
  limit = 32 * 1024,
): Promise<DocumentsResult<T>> {
  try {
    const response = await fetch(path, options);
    if (!statuses.includes(response.status))
      return failed(
        response.status,
        response.headers.get('Content-Type'),
        await problemBody(response),
      );
    return { ok: true, value: decode(await readBoundedJson(response, limit)) };
  } catch {
    return { ok: false, status: 0 };
  }
}

function sendJson(
  method: 'POST' | 'PATCH',
  headers: Headers,
  signal: AbortSignal,
  data: object,
  timeout?: number,
): RequestInit {
  return {
    ...pimRequest(
      { ...headers, 'Content-Type': 'application/json' },
      signal,
      timeout,
    ),
    method,
    body: JSON.stringify(data),
  };
}

export function listDocuments(
  filters: DocumentFilters,
  headers: Headers,
  signal: AbortSignal,
  cursor?: string,
  limit = documentPageSize,
) {
  const params = new URLSearchParams();
  if (filters.subject) {
    params.set('entity_kind', filters.subject.kind);
    params.set('entity_id', filters.subject.id);
  }
  if (filters.q) params.set('q', filters.q);
  if (filters.category) params.set('category', filters.category);
  if (filters.mediaType) params.set('media_type', filters.mediaType);
  if (filters.sort) params.set('sort', filters.sort);
  params.set('limit', String(limit));
  if (cursor) params.set('cursor', cursor);
  return json(
    `${documentsRoot}?${params}`,
    pimRequest(headers, signal),
    [200],
    (body): DocumentPage => {
      const { items, next_cursor } = object(body);
      if (!Array.isArray(items) || items.length > limit)
        throw new Error('Invalid Documents page');
      const rows = items.map((item: unknown) =>
        documentRecord(item, filters.subject),
      );
      if (new Set(rows.map((item) => item.document_id)).size !== rows.length)
        throw new Error('Duplicate document');
      return { items: rows, nextCursor: cursorValue(next_cursor, cursor) };
    },
    1024 * 1024,
  );
}

export function readDocument(
  documentId: string,
  headers: Headers,
  signal: AbortSignal,
  subject?: DocumentSubject,
) {
  return json(
    `${documentsRoot}/${documentId}`,
    pimRequest(headers, signal),
    [200],
    (body) => documentRecord(body, subject, documentId),
  );
}

export function readDocumentVersions(
  documentId: string,
  headers: Headers,
  signal: AbortSignal,
) {
  return json(
    `${documentsRoot}/${documentId}/versions`,
    pimRequest(headers, signal),
    [200],
    (body) => {
      if (!Array.isArray(body) || body.length > documentHistoryLimit)
        throw new Error('Invalid document history');
      return body.map((entry: unknown, index) => {
        const version = documentVersion(entry, documentId);
        if (version.version !== index + 1)
          throw new Error('Incomplete document history');
        return version;
      });
    },
    1024 * 1024,
  );
}

export function readDocumentVersion(
  documentId: string,
  version: number,
  headers: Headers,
  signal: AbortSignal,
) {
  return json(
    `${documentsRoot}/${documentId}/versions/${version}`,
    pimRequest(headers, signal),
    [200],
    (body) => {
      const result = documentVersion(body, documentId);
      if (result.version !== version)
        throw new Error('Unexpected document version');
      return result;
    },
  );
}

export function updateDocumentMetadata(
  document: Pick<DocumentRecord, 'document_id' | 'revision'>,
  change: MetadataChange,
  headers: Headers,
  signal: AbortSignal,
  subject?: DocumentSubject,
) {
  return json(
    `${documentsRoot}/${document.document_id}`,
    sendJson('PATCH', headers, signal, {
      expected_revision: document.revision,
      ...change,
    }),
    [200],
    (body) => {
      const result = documentRecord(body, subject, document.document_id);
      if (result.revision <= document.revision)
        throw new Error('Metadata change was not confirmed');
      return result;
    },
  );
}

export function addDocumentLink(
  document: Pick<DocumentRecord, 'document_id' | 'revision'>,
  target: DocumentSubject,
  headers: Headers,
  signal: AbortSignal,
) {
  return json(
    `${documentsRoot}/${document.document_id}/links`,
    sendJson('POST', headers, signal, {
      expected_revision: document.revision,
      reference: { kind: target.kind, id: target.id },
    }),
    [200],
    (body) => documentRecord(body, target, document.document_id),
  );
}

export function removeDocumentLink(
  document: Pick<DocumentRecord, 'document_id' | 'revision'>,
  target: DocumentSubject,
  headers: Headers,
  signal: AbortSignal,
) {
  const params = new URLSearchParams({
    expected_revision: String(document.revision),
  });
  return json(
    `${documentsRoot}/${document.document_id}/links/${target.kind}/${target.id}?${params}`,
    { ...pimRequest(headers, signal), method: 'DELETE' },
    [200],
    (body) => {
      const result = documentRecord(body, undefined, document.document_id);
      if (result.references.some((entry) => sameSubject(entry, target)))
        throw new Error('Link removal was not confirmed');
      return result;
    },
  );
}

export function listDocumentCategories(headers: Headers, signal: AbortSignal) {
  return json(
    `${documentsRoot}/categories`,
    pimRequest(headers, signal),
    [200],
    (body): DocumentCategory[] => {
      if (!Array.isArray(body) || body.length > 500)
        throw new Error('Invalid categories');
      const categories = body.map((entry: unknown) => {
        const { code, name, description } = object(entry);
        if (!validCategoryCode(code) || !boundedText(name, 100))
          throw new Error('Invalid category');
        return { code, name, description: nullableText(description, 500) };
      });
      if (
        new Set(categories.map(({ code }) => code)).size !== categories.length
      )
        throw new Error('Duplicate category');
      return categories;
    },
    256 * 1024,
  );
}

export function listDocumentAudit(
  documentId: string,
  headers: Headers,
  signal: AbortSignal,
  cursor?: string,
) {
  const params = new URLSearchParams({ limit: String(documentPageSize) });
  if (cursor) params.set('cursor', cursor);
  return json(
    `${documentsRoot}/${documentId}/audit?${params}`,
    pimRequest(headers, signal),
    [200],
    (body): DocumentAuditPage => {
      const { items, next_cursor } = object(body);
      if (!Array.isArray(items) || items.length > documentPageSize)
        throw new Error('Invalid audit page');
      return {
        items: items.map((entry: unknown) => {
          const { at, actor_id, action, outcome, reason, version } =
            object(entry);
          if (
            !date(at) ||
            !id(actor_id) ||
            !boundedText(action, 64) ||
            !boundedText(outcome, 64) ||
            (version !== null && !integer(version, 1))
          )
            throw new Error('Invalid audit entry');
          return {
            at,
            actor_id: actor_id.toLowerCase(),
            action,
            outcome,
            reason: nullableText(reason, 500),
            version,
          };
        }),
        nextCursor: cursorValue(next_cursor, cursor),
      };
    },
    256 * 1024,
  );
}

export function stageUpload(
  declaration: UploadDeclaration,
  headers: Headers,
  signal: AbortSignal,
) {
  return json(
    `${documentsRoot}/uploads`,
    sendJson('POST', headers, signal, declaration),
    [200, 201],
    (body) => uploadReceipt(body, declaration),
  );
}

export function readUpload(
  receipt: UploadReceipt,
  declaration: UploadDeclaration,
  headers: Headers,
  signal: AbortSignal,
) {
  return json(
    `${documentsRoot}/uploads/${receipt.id}`,
    pimRequest(headers, signal),
    [200],
    (body) => uploadReceipt(body, declaration, receipt),
  );
}

// XMLHttpRequest reports upload progress; fetch does not. The response is
// decoded exactly like the other owner reads.
export function storeUpload(
  receipt: UploadReceipt,
  declaration: UploadDeclaration,
  file: Blob,
  headers: Headers,
  signal: AbortSignal,
  progress: (sent: number) => void,
): Promise<DocumentsResult<UploadReceipt>> {
  const path = `${documentsRoot}/uploads/${receipt.id}/content`;
  return new Promise((resolve) => {
    if (signal.aborted) return resolve({ ok: false, status: 0 });
    const request = new XMLHttpRequest();
    const abort = () => request.abort();
    const finish = (result: DocumentsResult<UploadReceipt>) => {
      signal.removeEventListener('abort', abort);
      resolve(result);
    };
    try {
      request.open('PUT', path);
      for (const [name, value] of Object.entries({
        ...headers,
        'Content-Type': declaration.media_type,
      }))
        request.setRequestHeader(name, value);
    } catch {
      return finish({ ok: false, status: 0 });
    }
    request.timeout = 45_000 + Math.ceil(file.size / (1024 * 1024)) * 2_000;
    request.responseType = 'text';
    request.upload.onprogress = (event) =>
      progress(Math.min(event.loaded, file.size));
    request.onload = () => {
      // Documents never redirects; a different final URL is not the owner.
      if (new URL(request.responseURL).pathname !== path)
        return finish({ ok: false, status: 0 });
      if (request.status !== 200)
        return finish(
          failed(
            request.status,
            request.getResponseHeader('Content-Type'),
            parsedProblem(request.responseText),
          ),
        );
      const text = request.responseText;
      try {
        if (text.length > 32 * 1024) throw new Error('Response too large');
        finish({
          ok: true,
          value: uploadReceipt(JSON.parse(text), declaration, receipt),
        });
      } catch {
        finish({ ok: false, status: 0 });
      }
    };
    request.onerror =
      request.ontimeout =
      request.onabort =
        () => finish({ ok: false, status: 0 });
    signal.addEventListener('abort', abort, { once: true });
    request.send(file);
  });
}

export function matchesRelease(
  version: DocumentVersion,
  declaration: UploadDeclaration,
): boolean {
  return (
    version.version === expectedVersion(declaration) + 1 &&
    version.file_name === declaration.file_name &&
    version.media_type === declaration.media_type &&
    version.size_bytes === declaration.size_bytes &&
    version.sha256 === declaration.sha256
  );
}

export function publishUpload(
  receipt: UploadReceipt,
  declaration: UploadDeclaration,
  headers: Headers,
  signal: AbortSignal,
) {
  return json(
    `${documentsRoot}/uploads/${receipt.id}/finalize`,
    { ...pimRequest(headers, signal, 45000), method: 'POST' },
    [200, 201],
    (body): Released => {
      const raw = object(body);
      const document = documentRecord(
        raw['document'],
        undefined,
        receipt.documentId,
      );
      const version = documentVersion(raw['version'], receipt.documentId);
      if (
        !matchesRelease(version, declaration) ||
        document.current.version < version.version
      )
        throw new Error('Publish response differs from the upload');
      return { document, version };
    },
  );
}

// Reads the verified bytes of one immutable version through a short-lived,
// actor-bound grant. Nothing is opened or rendered here.
export async function readDocumentBytes(
  version: DocumentVersion,
  headers: Headers,
  signal: AbortSignal,
): Promise<DocumentsResult<Uint8Array<ArrayBuffer>>> {
  const grant = await json(
    `${documentsRoot}/${version.document_id}/versions/${version.version}/download-grants`,
    { ...pimRequest(headers, signal), method: 'POST' },
    [201],
    (body) => {
      const { grant, redeem_path, expires_at } = object(body);
      const prefix = `${documentsRoot}/downloads/`;
      if (
        !checksum(grant) ||
        typeof redeem_path !== 'string' ||
        !redeem_path.startsWith(prefix) ||
        !id(redeem_path.slice(prefix.length)) ||
        !date(expires_at)
      )
        throw new Error('Invalid download grant');
      return { grant, redeem_path };
    },
  );
  if (!grant.ok) return grant;
  try {
    const response = await fetch(
      grant.value.redeem_path,
      sendJson('POST', headers, signal, { grant: grant.value.grant }, 45000),
    );
    if (
      response.status !== 200 ||
      response.headers.get('X-Document-Sha256') !== version.sha256
    ) {
      void response.body?.cancel().catch(() => undefined);
      return { ok: false, status: response.status };
    }
    const reader = response.body?.getReader();
    if (!reader) return { ok: false, status: 0 };
    const bytes = new Uint8Array(version.size_bytes);
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (length + value.byteLength > bytes.byteLength)
          throw new Error('Download exceeds the published size');
        bytes.set(value, length);
        length += value.byteLength;
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    if (length !== bytes.byteLength || (await sha256(bytes)) !== version.sha256)
      return { ok: false, status: 0 };
    return { ok: true, value: bytes };
  } catch {
    return { ok: false, status: 0 };
  }
}

export function downloadName(file: DocumentFile, extension?: string): string {
  const safeName =
    file.file_name.replace(/[<>:|?*\p{Cf}]/gu, '_').replace(/[. ]+$/, '') ||
    'document';
  return !extension || safeName.toLowerCase().endsWith(extension)
    ? safeName
    : `${safeName}${extension}`;
}

export async function sha256(bytes: BufferSource): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}

// Parses the bookmarkable list criteria; anything else makes the link invalid.
export function documentCriteria(
  params: Pick<URLSearchParams, 'getAll'> & { keys: readonly string[] },
): DocumentFilters | null {
  if (
    params.keys.some(
      (key) =>
        !['tenant', 'organization', 'q', 'category', 'type', 'sort'].includes(
          key,
        ) || params.getAll(key).length !== 1,
    )
  )
    return null;
  const [q] = params.getAll('q');
  const [category] = params.getAll('category');
  const [mediaType] = params.getAll('type');
  const [sort] = params.getAll('sort');
  const matchedSort = documentSorts.find((choice) => choice === sort);
  if (
    (q !== undefined && !validDocumentQuery(q)) ||
    (category !== undefined && !validCategoryCode(category)) ||
    (mediaType !== undefined && !validMediaType(mediaType)) ||
    (sort !== undefined && !matchedSort)
  )
    return null;
  return {
    q: q?.trim(),
    category,
    mediaType,
    sort: matchedSort,
  };
}

// Reads one Article by exact SKU from its owner, to link a document to it.
export async function findLinkArticle(
  owner: {
    headers: Record<string, string>;
    signal: AbortSignal;
  },
  sku: string,
): Promise<{ value: Article } | { message: Message }> {
  const filter = { kind: 'sku', value: sku } as const;
  try {
    const response = await fetch(
      articleSearchEvidence(filter),
      pimRequest(owner.headers, owner.signal),
    );
    if (response.status === 401 || response.status === 403)
      return { message: 'denied' };
    if (response.status === 404) return { message: 'articleSearchEmpty' };
    if (response.status !== 200) return { message: 'unavailable' };
    const value = await readBoundedJson(response, 16 * 1024);
    const row =
      value && typeof value === 'object'
        ? (value as Record<string, unknown>)
        : null;
    const match =
      row?.['tenant_id'] === owner.headers['X-Erp4us-Tenant'] &&
      row?.['organization_id'] === owner.headers['X-Erp4us-Organization']
        ? decodeArticleMatches(value, filter)?.matches[0]
        : undefined;
    return match ? { value: match } : { message: 'unavailable' };
  } catch {
    return { message: 'unavailable' };
  }
}

// Untrusted supplier text from one released mail or PDF version of a document
// linked to an issued purchase order. Read-only; never rendered as markup.
export const evidenceMediaTypes = {
  'message/rfc822': 'mail',
  'application/pdf': 'pdf',
} as const;
export type EvidenceKind =
  (typeof evidenceMediaTypes)[keyof typeof evidenceMediaTypes];
const evidenceStatuses = {
  mail: [
    'text_available',
    'ambiguous_plain_text',
    'malformed_mail',
    'mail_too_large',
    'text_too_large',
    'unsupported_msg',
    'unsupported_media_type',
    'no_plain_text',
    'unsupported_encoding',
    'binary_text',
  ],
  pdf: [
    'text_available',
    'ambiguous_text',
    'malformed_pdf',
    'encrypted_pdf',
    'scan_or_no_text',
    'unsupported_pdf',
    'unsupported_media_type',
    'pdf_limit_exceeded',
  ],
} as const;
export type EvidenceStatus =
  | (typeof evidenceStatuses.mail)[number]
  | (typeof evidenceStatuses.pdf)[number];
export interface PurchaseOrderEvidence {
  kind: EvidenceKind;
  status: EvidenceStatus;
  // MIME part for mail, page for PDF; only with text.
  location: number | null;
  text: string | null;
}

export function decodePurchaseOrderEvidence(
  body: unknown,
  kind: EvidenceKind,
  version: DocumentVersion,
  purchaseOrderId: string,
): PurchaseOrderEvidence {
  const value = object(body);
  const locationKey = kind === 'mail' ? 'mime_part' : 'page';
  const allowed = new Set([
    'document_id',
    'version',
    'purchase_order_id',
    'sha256',
    'media_type',
    'status',
    locationKey,
    'text',
  ]);
  const status = evidenceStatuses[kind].find(
    (known: string) => known === value['status'],
  );
  const location = value[locationKey];
  const text = value['text'];
  const withText = status === 'text_available';
  if (
    Object.keys(value).some((key) => !allowed.has(key)) ||
    value['document_id'] !== version.document_id ||
    value['version'] !== version.version ||
    value['purchase_order_id'] !== purchaseOrderId ||
    value['sha256'] !== version.sha256 ||
    typeof value['media_type'] !== 'string' ||
    !status ||
    (withText
      ? !Number.isInteger(location) ||
        (location as number) < 1 ||
        (location as number) > (kind === 'mail' ? 32 : 8) ||
        typeof text !== 'string' ||
        text.length < 1 ||
        new TextEncoder().encode(text).length > 4096 ||
        text.split('\n').length > 32
      : location !== undefined || text !== undefined)
  )
    throw new Error('Invalid purchase-order evidence');
  return {
    kind,
    status,
    location: withText ? (location as number) : null,
    text: withText ? (text as string) : null,
  };
}

export function readPurchaseOrderEvidence(
  kind: EvidenceKind,
  version: DocumentVersion,
  purchaseOrderId: string,
  headers: Headers,
  signal: AbortSignal,
) {
  return json(
    `${documentsRoot}/${version.document_id}/versions/${version.version}/purchase-orders/${purchaseOrderId}/${kind}-evidence`,
    pimRequest(headers, signal, 15_000),
    [200],
    (body) => decodePurchaseOrderEvidence(body, kind, version, purchaseOrderId),
  );
}
