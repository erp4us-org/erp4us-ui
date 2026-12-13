import { createHash, randomBytes, randomUUID } from 'node:crypto';

const root = '/v1/documents';
const pdf = 'application/pdf';
const read = 'documents.document.read';
const upload = 'documents.upload';
const download = 'documents.version.read';
const limit = 10 * 1024 * 1024;
const now = () => new Date().toISOString();
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const deadline = (seconds) =>
  new Date(Date.now() + seconds * 1000).toISOString();

export function newDocumentsScenario() {
  return { documents: new Map(), uploads: new Map(), grants: new Map() };
}

function documentView({ id, title, references, versions }) {
  const { version, file_name, media_type, size_bytes, released_at } =
    versions.at(-1);
  return {
    document_id: id,
    title,
    references,
    revision: 1,
    description: null,
    category: null,
    current: { version, file_name, media_type, size_bytes },
    created_at: versions[0].released_at,
    updated_at: released_at,
  };
}

function uploadView(item) {
  const { id, documentId, state, expected, declaration, expiresAt } = item;
  return {
    upload_id: id,
    document_id: documentId,
    state,
    expected_version: expected,
    file_name: declaration.file_name,
    media_type: pdf,
    size_bytes: declaration.size_bytes,
    sha256: declaration.sha256,
    content_path: `${root}/uploads/${id}/content`,
    expires_at: expiresAt,
    version: state === 'released' ? expected + 1 : null,
    reason: null,
  };
}

export async function simulateDocuments(
  state,
  {
    request,
    response,
    path,
    query,
    records,
    json,
    send,
    scoped,
    reject,
    actor,
  },
) {
  const { documents, uploads, grants } = state;
  const { method } = request;
  const scope = `${request.headers['x-erp4us-tenant']}/${request.headers['x-erp4us-organization']}`;
  const matches = (id) => records.some((article) => article.id === id);
  const canRead = (item) =>
    item?.scope === scope &&
    item.references.every((ref) => ref.kind === 'article' && matches(ref.id));
  const missing = () => reject(404, 'document_not_found');
  const reply = (value, status = 200) => send(response, status, value);
  const [id, action, version, operation] = path
    .slice(root.length + 1)
    .split('/');
  if (method === 'GET' && path === root)
    return scoped([read, 'master-data.article.read'], () => {
      const article = query.get('entity_id');
      if (query.get('entity_kind') !== 'article' || !matches(article))
        return missing();
      const linked = [...documents.values()].filter(
        (item) =>
          canRead(item) && item.references.some((ref) => ref.id === article),
      );
      const start = Number(query.get('cursor') ?? 0);
      const stop = start + 25;
      return reply({
        items: linked.slice(start, stop).map(documentView),
        next_cursor: linked.length > stop ? String(stop) : null,
      });
    });
  if (id === 'uploads')
    return scoped(
      [upload, 'master-data.article.read', 'master-data.article.rename'],
      async () => {
        if (method === 'POST' && !action) {
          const declaration = await json(request);
          if (
            !declaration ||
            declaration.media_type !== pdf ||
            !declaration.command_id ||
            !Number.isSafeInteger(declaration.size_bytes) ||
            declaration.size_bytes < 1
          )
            return reject(422, 'invalid_declaration');
          if (declaration.size_bytes > limit) return reject(413, 'file_limit');
          const original = [...uploads.values()].find(
            (item) =>
              item.scope === scope &&
              item.declaration.command_id === declaration.command_id,
          );
          if (original)
            return JSON.stringify(original.declaration) ===
              JSON.stringify(declaration)
              ? reply(uploadView(original))
              : reject(409, 'changed_declaration');
          const existing = documents.get(declaration.document_id);
          const references =
            existing?.references ?? declaration.document?.references;
          if (!references?.length || !canRead({ scope, references }))
            return missing();
          if (
            existing &&
            (!canRead(existing) ||
              existing.versions.length !== declaration.expected_version)
          )
            return reject(409, 'stale_version');
          const item = {
            id: randomUUID(),
            scope,
            declaration,
            references,
            documentId: existing?.id ?? randomUUID(),
            expected: existing?.versions.length ?? 0,
            state: 'staged',
            expiresAt: deadline(900),
          };
          uploads.set(item.id, item);
          return reply(uploadView(item), 201);
        }
        const item = uploads.get(action);
        if (!canRead(item)) return missing();
        if (
          item.state !== 'released' &&
          Date.parse(item.expiresAt) <= Date.now()
        )
          item.state = 'expired';
        if (method === 'GET' && !version) return reply(uploadView(item));
        if (item.state === 'expired') return reject(410, 'upload_expired');
        if (method === 'PUT' && version === 'content' && !operation) {
          if (item.state === 'released') return reply(uploadView(item));
          const chunks = [];
          let size = 0;
          for await (const chunk of request) {
            size += chunk.length;
            if (size <= limit) chunks.push(chunk);
          }
          if (size > limit) return reject(413, 'file_limit');
          const bytes = Buffer.concat(chunks);
          if (
            request.headers['content-type'] !== pdf ||
            bytes.length !== item.declaration.size_bytes ||
            hash(bytes) !== item.declaration.sha256 ||
            bytes.subarray(0, 5).toString() !== '%PDF-'
          )
            return reject(422, 'file_mismatch');
          item.state = 'stored';
          item.bytes = bytes;
          return reply(uploadView(item));
        }
        if (method === 'POST' && version === 'finalize' && !operation) {
          const document = documents.get(item.documentId) ?? {
            id: item.documentId,
            title: item.declaration.document?.title,
            scope,
            references: item.references.map((ref) => ({
              ...ref,
              linked_at: now(),
            })),
            versions: [],
          };
          if (item.state === 'released') {
            const { bytes, ...release } = document.versions[item.expected];
            return reply({
              document: documentView(document),
              version: release,
            });
          }
          if (
            item.state !== 'stored' ||
            document.versions.length !== item.expected
          )
            return reject(409, 'not_ready_or_stale');
          const release = {
            document_id: document.id,
            version: item.expected + 1,
            file_name: item.declaration.file_name,
            media_type: pdf,
            size_bytes: item.declaration.size_bytes,
            sha256: item.declaration.sha256,
            released_at: now(),
            released_by: actor,
          };
          document.versions.push({ ...release, bytes: item.bytes });
          item.state = 'released';
          documents.set(document.id, document);
          return reply(
            { document: documentView(document), version: release },
            201,
          );
        }
        return missing();
      },
    );
  if (id === 'downloads' && method === 'POST' && !version)
    return scoped([download, 'master-data.article.read'], async () => {
      const grant = grants.get(action);
      const body = await json(request);
      if (!grant || grant.secret !== body?.grant || !canRead(grant.document))
        return missing();
      if (Date.parse(grant.expiresAt) <= Date.now())
        return reject(410, 'grant_expired');
      const { bytes, sha256 } = grant.version;
      response.writeHead(200, {
        'Content-Type': pdf,
        'Content-Disposition': 'attachment',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Document-Sha256': sha256,
      });
      response.end(bytes);
    });
  const item = documents.get(id);
  if (method === 'GET')
    return scoped([read, 'master-data.article.read'], () => {
      if (!canRead(item)) return missing();
      if (!action) return reply(documentView(item));
      if (action !== 'versions' || operation) return missing();
      if (!version)
        return reply(
          item.versions.slice(0, 1000).map(({ bytes, ...entry }) => entry),
        );
      if (!item.versions[Number(version) - 1]) return missing();
      const { bytes, ...entry } = item.versions[Number(version) - 1];
      return reply(entry);
    });
  if (
    method === 'POST' &&
    action === 'versions' &&
    operation === 'download-grants'
  )
    return scoped([download, 'master-data.article.read'], () => {
      if (!canRead(item) || !item.versions[Number(version) - 1])
        return missing();
      const grantId = randomUUID();
      const secret = randomBytes(32).toString('hex');
      const expiresAt = deadline(60);
      grants.set(grantId, {
        secret,
        expiresAt,
        document: item,
        version: item.versions[Number(version) - 1],
      });
      return reply(
        {
          grant: secret,
          redeem_path: `${root}/downloads/${grantId}`,
          expires_at: expiresAt,
        },
        201,
      );
    });
  return missing();
}
