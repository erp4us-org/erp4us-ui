import { isArticleId } from './article-api';
import { readBoundedJson } from './bounded-json';
import { lifecycles, standardKinds } from './article-pim';
import { pimRequest, type PimRead } from './article-pim-editor';

const documentUse = ['allowed', 'discouraged', 'denied'] as const;
export const imageTypes = ['image/png', 'image/jpeg', 'image/webp'] as const;
const maxPreviewBytes = 5 * 1024 * 1024;
export const articleImageRead = 'master-data.article-image.read';
export const articleImageWrite = 'master-data.article-image.write';

export type Management = {
  revision: number;
  lifecycle: (typeof lifecycles)[number];
  standardKind: (typeof standardKinds)[number];
  references: readonly string[];
  documentUse: (typeof documentUse)[number];
  preferred: boolean;
  reason?: string;
};
export type ArticleImage = {
  id: string;
  alt: string;
  description: string;
  size: number;
  mime: (typeof imageTypes)[number];
  sha256: string;
  thumbnail: boolean;
};
export type ArticleImages = {
  revision: number;
  items: ArticleImage[];
  configured: boolean;
  maxBytes: number;
  maxImages: number;
  acceptedTypes: string[];
};

function isValue<T extends string>(
  choices: readonly T[],
  value: unknown,
): value is T {
  return choices.some((choice) => choice === value);
}

function denied(response: Response) {
  return response.status === 401 || response.status === 403;
}

export async function readArticleManagement(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<PimRead<Management>> {
  try {
    const response = await fetch(
      `/v1/articles/${id}/management`,
      pimRequest(headers, signal),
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
      value: {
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

function count(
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

function decodeImage(raw: unknown, index: number): ArticleImage | null {
  if (!raw || typeof raw !== 'object') return null;
  const {
    id,
    position,
    is_primary,
    alt_text: alt,
    description,
    size_bytes: size,
    content_type: mime,
    sha256,
    thumbnail,
  } = raw as Record<string, unknown>;
  if (
    typeof id !== 'string' ||
    !isArticleId(id) ||
    position !== index ||
    is_primary !== (index === 0) ||
    typeof alt !== 'string' ||
    !alt.trim() ||
    [...alt].length > 250 ||
    (description != null && typeof description !== 'string') ||
    !count(size, 1) ||
    !isValue(imageTypes, mime) ||
    typeof sha256 !== 'string' ||
    !/^[0-9a-f]{64}$/.test(sha256)
  )
    return null;
  return {
    id,
    alt,
    description: description ?? '',
    size,
    mime,
    sha256,
    thumbnail: !!thumbnail,
  };
}

export async function readArticleImages(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<PimRead<ArticleImages>> {
  try {
    const response = await fetch(
      `/v1/articles/${id}/images`,
      pimRequest(headers, signal),
    );
    if (denied(response)) return { kind: 'denied' };
    if (response.status !== 200) return { kind: 'unavailable' };
    // Twelve images can each carry 1,250 Unicode characters plus metadata.
    const raw = await readBoundedJson(response, 128 * 1024);
    if (!raw || typeof raw !== 'object') return { kind: 'unavailable' };
    const { article_id, primary_image_id, images_revision, items, storage } =
      raw as Record<string, unknown>;
    if (
      article_id !== id ||
      !count(images_revision, 0) ||
      !Array.isArray(items) ||
      items.length > 12 ||
      !storage ||
      typeof storage !== 'object' ||
      !('configured' in storage) ||
      typeof storage.configured !== 'boolean' ||
      !('max_image_bytes' in storage) ||
      !count(storage.max_image_bytes, 1024, 25 * 1024 * 1024) ||
      !('max_images_per_article' in storage) ||
      !count(storage.max_images_per_article, 1, 12) ||
      !('accepted_content_types' in storage) ||
      !Array.isArray(storage.accepted_content_types) ||
      !storage.accepted_content_types.every((type: unknown) =>
        isValue(imageTypes, type),
      )
    )
      return { kind: 'unavailable' };
    const decoded: ArticleImage[] = [];
    for (const [index, rawImage] of items.entries()) {
      const image = decodeImage(rawImage, index);
      if (!image || decoded.some(({ id }) => id === image.id))
        return { kind: 'unavailable' };
      decoded.push(image);
    }
    if ((decoded[0]?.id ?? null) !== (primary_image_id ?? null))
      return { kind: 'unavailable' };
    return {
      kind: 'ready',
      value: {
        revision: images_revision,
        items: decoded,
        configured: storage.configured,
        maxBytes: storage.max_image_bytes,
        maxImages: storage.max_images_per_article,
        acceptedTypes: storage.accepted_content_types,
      },
    };
  } catch {
    return { kind: 'unavailable' };
  }
}

export async function readArticleImage(
  id: string,
  { id: imageId, thumbnail, size, mime }: ArticleImage,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<PimRead<Blob>> {
  const options = pimRequest(headers, signal);
  // Build same-origin URLs from validated IDs. Never send scoped headers to metadata URLs.
  const imagePath = `/v1/articles/${id}/images/${imageId}`;
  try {
    if (thumbnail) {
      const preview = await fetch(`${imagePath}/thumbnail`, options);
      if (preview.status !== 404) return readImageBytes(preview);
    }
    if (size > maxPreviewBytes) return { kind: 'unavailable' };
    const original = await fetch(`${imagePath}/content`, options);
    return readImageBytes(original, mime);
  } catch {
    return { kind: 'unavailable' };
  }
}

async function readImageBytes(
  response: Response,
  mime?: string,
): Promise<PimRead<Blob>> {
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
    ? { kind: 'ready', value: new Blob(chunks, { type }) }
    : { kind: 'unavailable' };
}
