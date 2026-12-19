import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { deflateSync } from 'node:zlib';

// In-memory Documents owner for `start:mock`, following documents-v1.yaml
// 1.2.0 (Backend erp4us#622). The simulation passes the owner records it
// serves per reference kind, with the read and attach grants of that owner.
const root = '/v1/documents';
const read = 'documents.document.read';
const directory = 'documents.directory.read';
const upload = 'documents.upload';
const download = 'documents.version.read';
const metadata = 'documents.metadata.write';
const linkWrite = 'documents.link.write';
const audit = 'documents.audit.read';
const limit = 10 * 1024 * 1024;
const msgLimit = 4 * 1024 * 1024;
const now = () => new Date().toISOString();
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const deadline = (seconds) =>
  new Date(Date.now() + seconds * 1000).toISOString();
const formats = {
  'application/pdf': (bytes) => bytes.subarray(0, 5).toString() === '%PDF-',
  'image/png': (bytes) =>
    bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
  'image/jpeg': (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8,
  'text/plain': utf8,
  'text/csv': utf8,
  'application/json': (bytes) => {
    try {
      JSON.parse(bytes.toString('utf8'));
      return true;
    } catch {
      return false;
    }
  },
  // Header block with From and Date; the body is never interpreted.
  'message/rfc822': (bytes) => {
    const text = bytes.subarray(0, 64 * 1024).toString('latin1');
    const end = text.search(/\r?\n\r?\n/);
    const head = end < 0 ? '' : text.slice(0, end);
    return /^From:\s*\S/im.test(head) && /^Date:\s*\S/im.test(head);
  },
  // A compound file container only; the mock does not check IPM.Note.
  'application/vnd.ms-outlook': (bytes) =>
    bytes.length <= msgLimit &&
    bytes.subarray(0, 8).equals(Buffer.from('d0cf11e0a1b11ae1', 'hex')),
};
// Documents 1.7 has the kinds drawing, supplier quote and data sheet in every
// organization; the others are configured.
const categories = [
  { code: 'data-sheet', name: 'Data sheet', description: null },
  { code: 'drawing', name: 'Drawing', description: null },
  { code: 'supplier-quote', name: 'Supplier quote', description: null },
  { code: 'certificate', name: 'Certificate', description: null },
  { code: 'test-report', name: 'Test report', description: null },
  { code: 'correspondence', name: 'Correspondence', description: null },
].map((category) => ({ ...category, created_at: '2026-12-01T08:00:00Z' }));

function utf8(bytes) {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

// A one-page PDF a browser can show: a framed sheet with a title block and
// a few synthetic outlines, like a simple part drawing.
function drawingPdf(title, subtitle) {
  const text = (value) => value.replace(/[()\\]/g, '');
  const content = [
    '0.2 0.2 0.2 RG 1 w 20 20 802 555 re S',
    '0.6 w 562 20 260 70 re S 562 55 m 822 55 l S',
    'BT /F1 14 Tf 572 66 Td (' + text(title) + ') Tj ET',
    'BT /F1 9 Tf 572 32 Td (' + text(subtitle) + ') Tj ET',
    '0.1 0.3 0.6 RG 1.4 w 120 200 360 220 re S',
    '300 310 m 300 330 l S 290 320 m 310 320 l S',
    '160 380 m 166 380 l S 440 380 m 446 380 l S',
    '160 240 m 166 240 l S 440 240 m 446 240 l S',
    '[4 3] 0 d 300 170 m 300 450 l S 90 310 m 510 310 l S [] 0 d',
    '0.6 w 120 160 m 480 160 l S 120 155 m 120 165 l S 480 155 m 480 165 l S',
    'BT /F1 9 Tf 285 147 Td (360) Tj ET',
    '560 200 m 760 200 l 760 420 l 560 420 l h S',
    '600 240 m 720 240 l 720 380 l 600 380 l h S',
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets)
    body += `${String(offset).padStart(10, '0')} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

// A small PNG drawing of an end plate: outline, bore and four holes.
function drawingPng() {
  const width = 480;
  const height = 320;
  const pixels = Buffer.alloc(height * (1 + width * 3), 255);
  const set = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const at = y * (1 + width * 3) + 1 + x * 3;
    pixels[at] = 30;
    pixels[at + 1] = 70;
    pixels[at + 2] = 150;
  };
  for (let y = 0; y < height; y++) pixels[y * (1 + width * 3)] = 0;
  for (let x = 60; x <= 420; x++) for (const y of [40, 41, 280, 281]) set(x, y);
  for (let y = 40; y <= 281; y++) for (const x of [60, 61, 420, 421]) set(x, y);
  const circle = (cx, cy, r) => {
    for (let a = 0; a < 720; a++) {
      const t = (a * Math.PI) / 360;
      set(Math.round(cx + r * Math.cos(t)), Math.round(cy + r * Math.sin(t)));
    }
  };
  circle(240, 160, 70);
  circle(240, 160, 71);
  for (const [x, y] of [
    [110, 85],
    [370, 85],
    [110, 235],
    [370, 235],
  ])
    circle(x, y, 12);
  for (let x = 150; x <= 330; x += 6) set(x, 160);
  for (let y = 70; y <= 250; y += 6) set(240, y);
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function crc32(bytes) {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

// A colleague who uploaded some of the synthetic files.
const colleague = {
  id: '5b0f7a3e-2c41-4d8e-9a6b-1f2e3d4c5b6a',
  name: 'Jonas Becker',
};

// Synthetic records so the overview and detail are not empty on start.
// `articleIds` maps article numbers to their IDs; `linked` are documents
// other scenarios link to their records ({ id, title, category, mediaType,
// refs, versions }).
export function newDocumentsScenario(
  scope,
  actor,
  articleIds = {},
  purchase = null,
  actorName = null,
  linked = [],
) {
  const documents = new Map();
  const auditLog = new Map();
  const motor24 = articleIds['NM-MOTOR-24'];
  const motor48 = articleIds['NM-MOTOR-48'];
  const article = (id) => ({ kind: 'article', id });
  // `versions` are [fileName, bytes, at, uploader] from oldest to newest.
  const seed = (
    title,
    category,
    mediaType,
    refs,
    versions,
    id = randomUUID(),
  ) => {
    const first = versions[0][2];
    const last = versions.at(-1)[2];
    documents.set(id, {
      id,
      scope,
      title,
      description: null,
      category,
      revision: versions.length,
      createdAt: first,
      updatedAt: last,
      references: refs.map((ref) => ({ ...ref, linked_at: first })),
      versions: versions.map(([fileName, bytes, at, by], index) => ({
        document_id: id,
        version: index + 1,
        file_name: fileName,
        media_type: mediaType,
        size_bytes: bytes.length,
        sha256: hash(bytes),
        released_at: at,
        released_by: by?.id ?? actor,
        released_by_name: by ? by.name : actorName,
        bytes,
      })),
    });
    auditLog.set(
      id,
      versions
        .map(([, , at, by], index) => ({
          at,
          actor_id: by?.id ?? actor,
          action: 'version.release',
          outcome: 'released',
          reason: null,
          version: index + 1,
        }))
        .reverse(),
    );
  };
  const one = (title, category, fileName, mediaType, bytes, refs, at, by) =>
    seed(title, category, mediaType, refs, [[fileName, bytes, at, by]]);
  const part = (sku) => articleIds[sku];
  if (part('NM-ENDPLATE'))
    one(
      'End plate drawing',
      'drawing',
      'nm-endplate.png',
      'image/png',
      drawingPng(),
      [article(part('NM-ENDPLATE'))],
      '2026-11-20T08:30:00Z',
      colleague,
    );
  if (part('NM-DRIVE'))
    one(
      'Drive module assembly drawing',
      'drawing',
      'nm-drive-assembly.pdf',
      'application/pdf',
      drawingPdf('NM-DRIVE Drive module', 'Assembly drawing, synthetic'),
      [article(part('NM-DRIVE'))],
      '2026-11-24T13:05:00Z',
      colleague,
    );
  if (part('NM-GEARBOX'))
    one(
      'Gearbox drawing',
      'drawing',
      'nm-gearbox.pdf',
      'application/pdf',
      drawingPdf('NM-GEARBOX Planetary gearbox', 'Part drawing, synthetic'),
      [article(part('NM-GEARBOX'))],
      '2026-11-26T10:40:00Z',
      null,
    );
  if (motor48) {
    seed(
      'Servo motor 48 V drawing',
      'drawing',
      'application/pdf',
      [article(motor48)],
      [
        [
          'nm-motor-48-v1.pdf',
          drawingPdf('NM-MOTOR-48 Servo motor', 'Version 1, synthetic'),
          '2026-10-14T09:00:00Z',
          colleague,
        ],
        [
          'nm-motor-48-v2.pdf',
          drawingPdf('NM-MOTOR-48 Servo motor', 'Version 2, flange changed'),
          '2026-12-01T15:20:00Z',
          null,
        ],
      ],
    );
    one(
      'VectorDrive quote 2026-114',
      'supplier-quote',
      'vectordrive-quote-2026-114.pdf',
      'application/pdf',
      drawingPdf('Quote 2026-114', 'VectorDrive Components, synthetic'),
      [article(motor48)],
      '2026-11-28T11:10:00Z',
      colleague,
    );
    one(
      'Servo motor 48 V datasheet',
      'data-sheet',
      'nm-motor-48-datasheet.pdf',
      'application/pdf',
      drawingPdf('NM-MOTOR-48 data sheet', 'Servo motor 48 V, synthetic'),
      [article(motor48)],
      '2026-12-02T09:15:00Z',
    );
    if (motor24)
      one(
        'Winding resistance test log',
        'test-report',
        'winding-test.csv',
        'text/csv',
        Buffer.from('sku,ohm\nNM-MOTOR-24,1.82\nNM-MOTOR-48,0.94\n'),
        [article(motor24), article(motor48)],
        '2026-12-03T14:40:00Z',
      );
  }
  if (purchase)
    one(
      'Supplier order confirmation',
      'correspondence',
      'supplier-confirmation.eml',
      'message/rfc822',
      Buffer.from(
        [
          `From: orders@${purchase.supplierCode.toLowerCase()}.example`,
          'To: purchasing@novamotion.example',
          'Date: Thu, 10 Dec 2026 10:12:00 +0100',
          `Subject: Confirmation ${purchase.number}`,
          'Content-Type: text/plain; charset=utf-8',
          '',
          `We confirm ${purchase.number} as ordered. Synthetic example.`,
          '',
        ].join('\r\n'),
      ),
      [
        { kind: 'purchase-order', id: purchase.id },
        { kind: 'partner', id: purchase.supplierId },
      ],
      '2026-12-10T09:20:00Z',
    );
  for (const { id, title, category, mediaType, refs, versions } of linked)
    seed(title, category, mediaType, refs, versions, id);
  return {
    documents,
    uploads: new Map(),
    grants: new Map(),
    audit: auditLog,
    actorName,
  };
}

function documentView(item) {
  const {
    version,
    file_name,
    media_type,
    size_bytes,
    released_at,
    released_by,
    released_by_name,
  } = item.versions.at(-1);
  return {
    document_id: item.id,
    title: item.title,
    description: item.description,
    category: item.category,
    revision: item.revision,
    references: item.references,
    current: {
      version,
      file_name,
      media_type,
      size_bytes,
      released_at,
      released_by,
      released_by_name: released_by_name ?? null,
    },
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  };
}

function versionView({ bytes, ...entry }) {
  return entry;
}

function uploadView(item) {
  const { id, documentId, state, expected, declaration, expiresAt } = item;
  return {
    upload_id: id,
    document_id: documentId,
    state,
    expected_version: expected,
    file_name: declaration.file_name,
    media_type: declaration.media_type,
    size_bytes: declaration.size_bytes,
    sha256: declaration.sha256,
    content_path: `${root}/uploads/${id}/content`,
    expires_at: expiresAt,
    version: state === 'released' ? expected + 1 : null,
    reason: null,
  };
}

function words(text) {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

export async function simulateDocuments(
  state,
  {
    request,
    response,
    path,
    query,
    json,
    send,
    scoped,
    reject,
    actor,
    owners,
    allowed,
  },
) {
  const { documents, uploads, grants } = state;
  const { method } = request;
  const scope = `${request.headers['x-erp4us-tenant']}/${request.headers['x-erp4us-organization']}`;
  // Every referenced owner must still allow the read, as in Documents.
  const owned = (ref) => {
    const owner = Object.hasOwn(owners, ref?.kind) ? owners[ref.kind] : null;
    return owner && allowed(...owner.read) && owner.ids.includes(ref.id)
      ? owner
      : null;
  };
  const canRead = (item) =>
    item?.scope === scope && item.references.every((ref) => owned(ref));
  const canAttach = (references) =>
    references.every((ref) => {
      const owner = owned(ref);
      return owner && allowed(...owner.attach);
    });
  const missing = () => reject(404, 'document_not_found');
  const reply = (value, status = 200) => send(response, status, value);
  const record = (item, action, outcome, version = null) => {
    const entries = state.audit.get(item.id) ?? [];
    entries.unshift({
      at: now(),
      actor_id: actor,
      action,
      outcome,
      reason: null,
      version,
    });
    state.audit.set(item.id, entries);
  };
  const [id, action, version, operation] = path
    .slice(root.length + 1)
    .split('/');

  if (method === 'GET' && path === root) {
    const kind = query.get('entity_kind');
    const entity = query.get('entity_id');
    if (!kind !== !entity)
      return reject(400, 'entity_kind and entity_id must be used together');
    if (entity && !Object.hasOwn(owners, kind))
      return reject(400, 'unsupported_entity_kind');
    return scoped(entity ? [read] : [read, directory], () => {
      if (entity && !owned({ kind, id: entity })) return missing();
      const terms = query.has('q') ? words(query.get('q')) : [];
      if (query.has('q') && !terms.length)
        return reject(400, 'q needs at least one letter or digit');
      const sort = query.get('sort') ?? 'updated_desc';
      const order = {
        updated_desc: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
        created_desc: (a, b) => b.createdAt.localeCompare(a.createdAt),
        title_asc: (a, b) => a.title.localeCompare(b.title),
        title_desc: (a, b) => b.title.localeCompare(a.title),
      }[sort];
      if (!order) return reject(400, 'Unsupported sort');
      const rows = [...documents.values()]
        .filter(
          (item) =>
            canRead(item) &&
            (!entity ||
              item.references.some(
                (ref) => ref.kind === kind && ref.id === entity,
              )) &&
            (!query.has('category') ||
              item.category === query.get('category')) &&
            (!query.has('media_type') ||
              item.versions.at(-1).media_type === query.get('media_type')) &&
            terms.every((term) =>
              words(`${item.title} ${item.versions.at(-1).file_name}`).some(
                (word) => word.startsWith(term),
              ),
            ),
        )
        .sort(order);
      const start = Number(query.get('cursor') ?? 0);
      const size = Number(query.get('limit') ?? 25);
      const stop = start + size;
      return reply({
        items: rows.slice(start, stop).map(documentView),
        next_cursor: rows.length > stop ? String(stop) : null,
      });
    });
  }
  if (method === 'GET' && id === 'categories' && !action)
    return scoped([read], () => reply(categories));
  if (id === 'uploads')
    return scoped([upload], async () => {
      if (method === 'POST' && !action) {
        const declaration = await json(request);
        if (
          !declaration ||
          !Object.hasOwn(formats, declaration.media_type) ||
          !declaration.command_id ||
          !Number.isSafeInteger(declaration.size_bytes) ||
          declaration.size_bytes < 1
        )
          return reject(422, 'invalid_declaration');
        if (
          declaration.size_bytes >
          (declaration.media_type === 'application/vnd.ms-outlook'
            ? msgLimit
            : limit)
        )
          return reject(413, 'file_limit');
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
        if (!canAttach(references)) return reject(403, 'attach_denied');
        if (
          declaration.document?.category &&
          !categories.some(({ code }) => code === declaration.document.category)
        )
          return reject(422, 'unknown_category');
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
      if (item.state !== 'released' && Date.parse(item.expiresAt) <= Date.now())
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
        const { media_type, size_bytes, sha256 } = item.declaration;
        if (
          request.headers['content-type'] !== media_type ||
          bytes.length !== size_bytes ||
          hash(bytes) !== sha256 ||
          !formats[media_type](bytes)
        )
          return reject(422, 'file_mismatch');
        item.state = 'stored';
        item.bytes = bytes;
        return reply(uploadView(item));
      }
      if (method === 'POST' && version === 'finalize' && !operation) {
        const at = now();
        const document = documents.get(item.documentId) ?? {
          id: item.documentId,
          title: item.declaration.document?.title,
          description: item.declaration.document?.description ?? null,
          category: item.declaration.document?.category ?? null,
          revision: 1,
          createdAt: at,
          updatedAt: at,
          scope,
          references: item.references.map((ref) => ({
            ...ref,
            linked_at: at,
          })),
          versions: [],
        };
        if (item.state === 'released')
          return reply({
            document: documentView(document),
            version: versionView(document.versions[item.expected]),
          });
        if (
          item.state !== 'stored' ||
          document.versions.length !== item.expected
        )
          return reject(409, 'not_ready_or_stale');
        const release = {
          document_id: document.id,
          version: item.expected + 1,
          file_name: item.declaration.file_name,
          media_type: item.declaration.media_type,
          size_bytes: item.declaration.size_bytes,
          sha256: item.declaration.sha256,
          released_at: at,
          released_by: actor,
          released_by_name: state.actorName ?? null,
        };
        document.versions.push({ ...release, bytes: item.bytes });
        document.updatedAt = at;
        item.state = 'released';
        documents.set(document.id, document);
        record(document, 'version.release', 'released', release.version);
        return reply(
          { document: documentView(document), version: release },
          201,
        );
      }
      return missing();
    });
  if (id === 'downloads' && method === 'POST' && !version)
    return scoped([download], async () => {
      const grant = grants.get(action);
      const body = await json(request);
      if (!grant || grant.secret !== body?.grant || !canRead(grant.document))
        return missing();
      if (Date.parse(grant.expiresAt) <= Date.now())
        return reject(410, 'grant_expired');
      const { bytes, sha256 } = grant.version;
      record(
        grant.document,
        'download.redeem',
        'granted',
        grant.version.version,
      );
      response.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': 'attachment',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Document-Sha256': sha256,
      });
      response.end(bytes);
    });
  const item = documents.get(id);
  if (method === 'GET' && action === 'audit' && !version)
    return scoped([audit, read], () => {
      if (!canRead(item)) return missing();
      const entries = state.audit.get(item.id) ?? [];
      const start = Number(query.get('cursor') ?? 0);
      const stop = start + Number(query.get('limit') ?? 25);
      return reply({
        items: entries.slice(start, stop),
        next_cursor: entries.length > stop ? String(stop) : null,
      });
    });
  if (method === 'GET')
    return scoped([read], () => {
      if (!canRead(item)) return missing();
      if (!action) return reply(documentView(item));
      if (action !== 'versions' || operation) return missing();
      if (!version) return reply(item.versions.slice(0, 1000).map(versionView));
      const entry = item.versions[Number(version) - 1];
      return entry ? reply(versionView(entry)) : missing();
    });
  if (method === 'PATCH' && !action)
    return scoped([metadata, read], async () => {
      if (!canRead(item)) return missing();
      const body = await json(request);
      if (!body || body.expected_revision !== item.revision)
        return reject(409, 'stale_revision');
      if (
        body.category &&
        !categories.some(({ code }) => code === body.category)
      )
        return reject(422, 'unknown_category');
      if ('title' in body) {
        if (!body.title?.trim()) return reject(422, 'invalid_title');
        item.title = body.title.trim();
      }
      if ('description' in body) item.description = body.description || null;
      if ('category' in body) item.category = body.category || null;
      item.revision += 1;
      item.updatedAt = now();
      record(item, 'document.update', 'updated');
      return reply(documentView(item));
    });
  if (action === 'links')
    return scoped([linkWrite], async () => {
      if (!canRead(item)) return missing();
      if (method === 'POST' && !version) {
        const body = await json(request);
        const target = body?.reference;
        if (!Object.hasOwn(owners, target?.kind))
          return reject(422, 'unknown_kind');
        if (!owned(target)) return missing();
        if (!canAttach([target])) return reject(403, 'attach_denied');
        if (
          item.references.some(
            (ref) => ref.kind === target.kind && ref.id === target.id,
          )
        )
          return reply(documentView(item));
        if (body.expected_revision !== item.revision)
          return reject(409, 'stale_revision');
        if (item.references.length >= 10) return reject(409, 'reference_limit');
        item.references.push({ ...target, linked_at: now() });
        item.revision += 1;
        item.updatedAt = now();
        record(item, 'link.add', 'added');
        return reply(documentView(item));
      }
      if (method === 'DELETE' && Object.hasOwn(owners, version) && operation) {
        if (Number(query.get('expected_revision')) !== item.revision)
          return reject(409, 'stale_revision');
        if (item.references.length < 2) return reject(409, 'last_reference');
        const same = (ref) => ref.kind === version && ref.id === operation;
        if (!item.references.some(same)) return missing();
        if (!canAttach(item.references.filter(same)))
          return reject(403, 'attach_denied');
        item.references = item.references.filter((ref) => !same(ref));
        item.revision += 1;
        item.updatedAt = now();
        record(item, 'link.remove', 'removed');
        return reply(documentView(item));
      }
      return missing();
    });
  if (
    method === 'POST' &&
    action === 'versions' &&
    operation === 'download-grants'
  )
    return scoped([download], () => {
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
