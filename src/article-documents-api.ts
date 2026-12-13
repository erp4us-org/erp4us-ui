import { isArticleId } from './article-api';
import { pimRequest } from './article-pim-editor';
import { readBoundedJson } from './bounded-json';

const root = '/v1/documents';
const pageSize = 25;
export const documentHistoryLimit = 1000;
export const documentByteLimit = 64 * 1024 * 1024;
export const documentReadGrant = 'documents.document.read';
export const documentDownloadGrant = 'documents.version.read';
export const documentUploadGrant = 'documents.upload';
export const pdfType = 'application/pdf';

const extensions = {
  [pdfType]: '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'text/plain': '.txt',
  'text/csv': '.csv',
  'application/json': '.json',
} as const;

type Headers = Record<string, string>;
type DocumentFile = {
  version: number;
  file_name: string;
  media_type: keyof typeof extensions;
  size_bytes: number;
};
export type ArticleDocument = {
  document_id: string;
  title: string;
  current: DocumentFile;
};
export type DocumentVersion = DocumentFile & {
  document_id: string;
  sha256: string;
  released_at: string;
};
export type DocumentPage = {
  items: ArticleDocument[];
  nextCursor: string | null;
};
export type UploadDeclaration = {
  command_id: string;
  file_name: string;
  media_type: typeof pdfType;
  size_bytes: number;
  sha256: string;
} & (
  | {
      document: {
        title: string;
        references: [{ kind: 'article'; id: string }];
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
type Released = { document: ArticleDocument; version: DocumentVersion };

export type DocumentsResult<T> =
  { ok: true; value: T } | { ok: false; status: number };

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

function fileName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    [...value].length <= 120 &&
    value !== '.' &&
    value !== '..' &&
    !/[/\\"\p{Cc}]/u.test(value)
  );
}

export function validDatasheet(file: File): boolean {
  return (
    fileName(file.name.trim()) &&
    /\.pdf$/i.test(file.name.trim()) &&
    (!file.type || file.type === pdfType) &&
    integer(file.size, 1, documentByteLimit)
  );
}

function documentFile(value: unknown): DocumentFile {
  const { version, file_name, media_type, size_bytes } = object(value);
  if (
    !integer(version, 1) ||
    !fileName(file_name) ||
    typeof media_type !== 'string' ||
    !Object.hasOwn(extensions, media_type) ||
    !integer(size_bytes, 1, documentByteLimit)
  )
    throw new Error('Invalid document file');
  return {
    version,
    file_name,
    media_type: media_type as keyof typeof extensions,
    size_bytes,
  };
}

function documentRecord(
  value: unknown,
  articleId: string,
  documentId?: string,
): ArticleDocument {
  const { document_id, title, references, current } = object(value);
  if (
    !id(document_id) ||
    (documentId && documentId !== document_id) ||
    typeof title !== 'string' ||
    !title.trim() ||
    [...title].length > 200 ||
    !Array.isArray(references) ||
    references.length > 10 ||
    !references.some((ref: unknown) => {
      const { kind, id } = object(ref);
      return kind === 'article' && id === articleId;
    })
  )
    throw new Error('Document is outside the Article selection');
  return { document_id, title, current: documentFile(current) };
}

function documentVersion(value: unknown, documentId: string): DocumentVersion {
  const { document_id, sha256, released_at } = object(value);
  if (document_id !== documentId || !checksum(sha256) || !date(released_at))
    throw new Error('Invalid document version');
  return { ...documentFile(value), document_id, sha256, released_at };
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
    content_path !== `${root}/uploads/${upload_id}/content` ||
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

async function json<T>(
  path: string,
  options: RequestInit,
  statuses: readonly number[],
  decode: (body: unknown) => T,
  limit = 32 * 1024,
): Promise<DocumentsResult<T>> {
  try {
    const response = await fetch(path, options);
    if (!statuses.includes(response.status)) {
      void response.body?.cancel().catch(() => undefined);
      if (
        response.status === 404 &&
        !response.headers
          .get('Content-Type')
          ?.startsWith('application/problem+json')
      )
        return { ok: false, status: 0 };
      return { ok: false, status: response.status };
    }
    return { ok: true, value: decode(await readBoundedJson(response, limit)) };
  } catch {
    return { ok: false, status: 0 };
  }
}

function postJson(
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
    method: 'POST',
    body: JSON.stringify(data),
  };
}

export function listArticleDocuments(
  articleId: string,
  headers: Headers,
  signal: AbortSignal,
  cursor?: string,
) {
  const params = new URLSearchParams({
    entity_kind: 'article',
    entity_id: articleId,
    limit: String(pageSize),
  });
  if (cursor) params.set('cursor', cursor);
  return json(
    `${root}?${params}`,
    pimRequest(headers, signal),
    [200],
    (body): DocumentPage => {
      const { items, next_cursor } = object(body);
      if (
        !Array.isArray(items) ||
        items.length > pageSize ||
        (next_cursor !== null &&
          (typeof next_cursor !== 'string' ||
            !next_cursor ||
            next_cursor.length > 1024 ||
            next_cursor === cursor))
      )
        throw new Error('Invalid Documents page');
      const rows = items.map((item: unknown) =>
        documentRecord(item, articleId),
      );
      if (new Set(rows.map((item) => item.document_id)).size !== rows.length)
        throw new Error('Duplicate document');
      return { items: rows, nextCursor: next_cursor };
    },
    512 * 1024,
  );
}

export function readArticleDocument(
  articleId: string,
  documentId: string,
  headers: Headers,
  signal: AbortSignal,
) {
  return json(
    `${root}/${documentId}`,
    pimRequest(headers, signal),
    [200],
    (body) => documentRecord(body, articleId, documentId),
  );
}

export function readDocumentVersions(
  documentId: string,
  headers: Headers,
  signal: AbortSignal,
) {
  return json(
    `${root}/${documentId}/versions`,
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
    `${root}/${documentId}/versions/${version}`,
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

export function stageDatasheet(
  declaration: UploadDeclaration,
  headers: Headers,
  signal: AbortSignal,
) {
  return json(
    `${root}/uploads`,
    postJson(headers, signal, declaration),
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
    `${root}/uploads/${receipt.id}`,
    pimRequest(headers, signal),
    [200],
    (body) => uploadReceipt(body, declaration, receipt),
  );
}

export function storeDatasheet(
  receipt: UploadReceipt,
  declaration: UploadDeclaration,
  file: File,
  headers: Headers,
  signal: AbortSignal,
) {
  return json(
    `${root}/uploads/${receipt.id}/content`,
    {
      ...pimRequest({ ...headers, 'Content-Type': pdfType }, signal, 45000),
      method: 'PUT',
      body: file,
    },
    [200],
    (body) => uploadReceipt(body, declaration, receipt),
  );
}

export function matchesRelease(
  version: DocumentVersion,
  declaration: UploadDeclaration,
): boolean {
  return (
    version.version === expectedVersion(declaration) + 1 &&
    version.file_name === declaration.file_name &&
    version.media_type === pdfType &&
    version.size_bytes === declaration.size_bytes &&
    version.sha256 === declaration.sha256
  );
}

export function publishDatasheet(
  articleId: string,
  receipt: UploadReceipt,
  declaration: UploadDeclaration,
  headers: Headers,
  signal: AbortSignal,
) {
  return json(
    `${root}/uploads/${receipt.id}/finalize`,
    {
      ...pimRequest(headers, signal, 45000),
      method: 'POST',
    },
    [200, 201],
    (body): Released => {
      const raw = object(body);
      const document = documentRecord(
        raw['document'],
        articleId,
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

export async function downloadDocumentVersion(
  version: DocumentVersion,
  headers: Headers,
  signal: AbortSignal,
): Promise<DocumentsResult<{ blob: Blob; name: string }>> {
  const grant = await json(
    `${root}/${version.document_id}/versions/${version.version}/download-grants`,
    { ...pimRequest(headers, signal), method: 'POST' },
    [201],
    (body) => {
      const { grant, redeem_path, expires_at } = object(body);
      const prefix = `${root}/downloads/`;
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
      postJson(headers, signal, { grant: grant.value.grant }, 45000),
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
    const extension = extensions[version.media_type];
    const safeName =
      version.file_name
        .replace(/[<>:|?*\p{Cf}]/gu, '_')
        .replace(/[. ]+$/, '') || 'document';
    const name = safeName.toLowerCase().endsWith(extension)
      ? safeName
      : `${safeName}${extension}`;
    return {
      ok: true,
      value: {
        blob: new Blob([bytes], { type: 'application/octet-stream' }),
        name,
      },
    };
  } catch {
    return { ok: false, status: 0 };
  }
}

export async function sha256(bytes: BufferSource): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}
