import { isArticleId } from './article-api';
import { readBoundedJson } from './bounded-json';

const lifecycles = [
  'draft',
  'active',
  'phase_out',
  'obsolete',
  'blocked',
] as const;
const standardKinds = ['regular', 'standard_part', 'company_standard'] as const;
const documentUse = ['allowed', 'discouraged', 'denied'] as const;
const imageTypes = ['image/png', 'image/jpeg', 'image/webp'] as const;
const maxPreviewBytes = 5 * 1024 * 1024;
export const articleImageRead = 'master-data.article-image.read';

type Unavailable = { kind: 'denied' | 'unavailable' };
type Management = {
  revision: number;
  lifecycle: (typeof lifecycles)[number];
  standardKind: (typeof standardKinds)[number];
  references: readonly string[];
  documentUse: (typeof documentUse)[number];
  preferred: boolean;
  reason?: string;
};
export type ManagementResult =
  { kind: 'ready'; facts: Management } | Unavailable;
export type ImageResult =
  | { kind: 'ready'; blob: Blob; alt: string }
  | { kind: 'empty' | 'noStorage' }
  | Unavailable;

function isValue<T extends string>(
  choices: readonly T[],
  value: unknown,
): value is T {
  return choices.some((choice) => choice === value);
}

function denied(response: Response) {
  return response.status === 401 || response.status === 403;
}

function requestOptions(
  headers: Record<string, string>,
  signal: AbortSignal,
): RequestInit {
  return {
    headers,
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    cache: 'no-store',
    redirect: 'error',
  };
}

export async function readArticleManagement(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ManagementResult> {
  try {
    const response = await fetch(
      `/v1/articles/${id}/management`,
      requestOptions(headers, signal),
    );
    if (denied(response)) return { kind: 'denied' };
    if (response.status !== 200) return { kind: 'unavailable' };
    const raw = await readBoundedJson(response, 16 * 1024);
    if (!raw || typeof raw !== 'object') return { kind: 'unavailable' };
    const value = raw as Record<string, unknown>;
    const {
      article_revision,
      lifecycle,
      standard_kind,
      standard_references,
      preferred,
      new_document_use,
      lifecycle_reason,
    } = value;
    if (
      value['article_id'] !== id ||
      typeof article_revision !== 'number' ||
      !Number.isSafeInteger(article_revision) ||
      article_revision < 1 ||
      !isValue(lifecycles, lifecycle) ||
      !isValue(standardKinds, standard_kind) ||
      !Array.isArray(standard_references) ||
      standard_references.length > 5 ||
      !standard_references.every(
        (reference: unknown) =>
          typeof reference === 'string' &&
          /^[A-Z]{2,10} [A-Z0-9 .:/_+-]{1,32}$/.test(reference),
      ) ||
      typeof preferred !== 'boolean' ||
      !isValue(documentUse, new_document_use) ||
      (lifecycle_reason !== undefined && typeof lifecycle_reason !== 'string')
    )
      return { kind: 'unavailable' };
    return {
      kind: 'ready',
      facts: {
        revision: article_revision,
        lifecycle,
        standardKind: standard_kind,
        references: standard_references,
        preferred,
        documentUse: new_document_use,
        reason: lifecycle_reason,
      },
    };
  } catch {
    return { kind: 'unavailable' };
  }
}

export async function readPrimaryArticleImage(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ImageResult> {
  const options = requestOptions(headers, signal);
  const path = `/v1/articles/${id}/images`;
  try {
    const response = await fetch(path, options);
    if (denied(response)) return { kind: 'denied' };
    if (response.status !== 200) return { kind: 'unavailable' };
    const raw = await readBoundedJson(response, 64 * 1024);
    if (!raw || typeof raw !== 'object') return { kind: 'unavailable' };
    const { article_id, primary_image_id, items, storage } = raw as Record<
      string,
      unknown
    >;
    if (
      article_id !== id ||
      !Array.isArray(items) ||
      items.length > 12 ||
      !storage ||
      typeof storage !== 'object' ||
      !('configured' in storage) ||
      typeof storage.configured !== 'boolean'
    )
      return { kind: 'unavailable' };
    if (!storage.configured) return { kind: 'noStorage' };
    if (!items.length && primary_image_id == null) return { kind: 'empty' };
    const primary: unknown = items[0];
    if (!primary || typeof primary !== 'object') return { kind: 'unavailable' };
    const {
      id: imageId,
      alt_text: alt,
      size_bytes: size,
      content_type: mime,
      thumbnail,
    } = primary as Record<string, unknown>;
    if (
      typeof imageId !== 'string' ||
      !isArticleId(imageId) ||
      imageId !== primary_image_id ||
      typeof alt !== 'string' ||
      !alt.trim() ||
      [...alt].length > 250 ||
      typeof size !== 'number' ||
      !Number.isSafeInteger(size) ||
      size < 1 ||
      !isValue(imageTypes, mime)
    )
      return { kind: 'unavailable' };

    // Build same-origin URLs from validated IDs. Do not send scoped headers to metadata URLs.
    const imagePath = `${path}/${imageId}`;
    if (thumbnail) {
      const preview = await fetch(`${imagePath}/thumbnail`, options);
      if (preview.status !== 404) return readImageBytes(preview, alt);
    }
    if (size > maxPreviewBytes) return { kind: 'unavailable' };
    const original = await fetch(`${imagePath}/content`, options);
    return readImageBytes(original, alt, mime);
  } catch {
    return { kind: 'unavailable' };
  }
}

async function readImageBytes(
  response: Response,
  alt: string,
  mime?: string,
): Promise<ImageResult> {
  if (denied(response)) return { kind: 'denied' };
  const type = response.headers.get('Content-Type');
  if (
    response.status !== 200 ||
    !isValue(imageTypes, type) ||
    (mime && mime !== type)
  )
    return { kind: 'unavailable' };
  const reader = response.body?.getReader();
  if (!reader) return { kind: 'unavailable' };
  const chunks: BlobPart[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxPreviewBytes) {
        await reader.cancel();
        return { kind: 'unavailable' };
      }
      chunks.push(new Uint8Array(value));
    }
  } catch {
    return { kind: 'unavailable' };
  } finally {
    reader.releaseLock();
  }
  return bytes
    ? { kind: 'ready', blob: new Blob(chunks, { type }), alt }
    : { kind: 'unavailable' };
}
