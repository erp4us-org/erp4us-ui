// Turns the verified bytes of one document version into something inert to
// show: a PDF or raster image as a typed blob, everything else as text.
// Nothing here renders markup from the file; mail and CSV become plain text.

export type PreviewContent =
  | { kind: 'pdf' | 'image'; blob: Blob }
  | { kind: 'text'; text: string }
  | { kind: 'csv'; rows: string[][]; more: boolean }
  | { kind: 'mail'; mail: MailPreview }
  | { kind: 'none' };

export interface MailPreview {
  from: string;
  to: string;
  subject: string;
  date: string;
  body: string | null;
  attachments: string[];
}

const images = new Set(['image/png', 'image/jpeg']);
const texts = new Set(['text/plain', 'application/json']);
const csvRows = 20;

export function previewKind(mediaType: string) {
  if (mediaType === 'application/pdf') return 'pdf';
  if (images.has(mediaType)) return 'image';
  if (mediaType === 'text/csv') return 'csv';
  if (mediaType === 'message/rfc822') return 'mail';
  if (texts.has(mediaType)) return 'text';
  return null;
}

export function previewContent(
  mediaType: string,
  bytes: Uint8Array<ArrayBuffer>,
): PreviewContent {
  const kind = previewKind(mediaType);
  if (kind === 'pdf')
    // Only a real PDF goes to the browser's PDF viewer.
    return startsWith(bytes, '%PDF-')
      ? { kind, blob: new Blob([bytes], { type: 'application/pdf' }) }
      : { kind: 'none' };
  if (kind === 'image')
    return { kind, blob: new Blob([bytes], { type: mediaType }) };
  if (kind === 'mail') {
    const mail = parseMail(latin1(bytes));
    return mail ? { kind, mail } : { kind: 'none' };
  }
  const text = utf8(bytes);
  if (text === null) return { kind: 'none' };
  if (kind === 'csv') return { kind, ...parseCsv(text) };
  if (kind === 'text') return { kind, text };
  return { kind: 'none' };
}

function startsWith(bytes: Uint8Array, prefix: string) {
  return [...prefix].every(
    (char, index) => bytes[index] === char.charCodeAt(0),
  );
}

function utf8(bytes: Uint8Array) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

function latin1(bytes: Uint8Array) {
  return new TextDecoder('latin1').decode(bytes);
}

// A small CSV reader: quoted fields, doubled quotes, comma or semicolon.
export function parseCsv(text: string): { rows: string[][]; more: boolean } {
  const firstLine = text.slice(0, text.search(/\r?\n|$/u));
  const separator =
    (firstLine.match(/;/gu)?.length ?? 0) >
    (firstLine.match(/,/gu)?.length ?? 0)
      ? ';'
      : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field === '') quoted = true;
    else if (char === separator) {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index++;
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
      if (rows.length > csvRows) break;
    } else field += char;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return { rows: rows.slice(0, csvRows + 1), more: rows.length > csvRows + 1 };
}

interface Part {
  headers: Map<string, string>;
  body: string;
}

function splitPart(raw: string): Part {
  const end = raw.search(/\r?\n\r?\n/u);
  const head = end < 0 ? raw : raw.slice(0, end);
  const body = end < 0 ? '' : raw.slice(end).replace(/^\r?\n\r?\n/u, '');
  const headers = new Map<string, string>();
  let name = '';
  for (const line of head.split(/\r?\n/u)) {
    if (/^[ \t]/u.test(line) && name)
      headers.set(name, `${headers.get(name)} ${line.trim()}`);
    else {
      const colon = line.indexOf(':');
      if (colon <= 0) continue;
      name = line.slice(0, colon).trim().toLowerCase();
      if (!headers.has(name)) headers.set(name, line.slice(colon + 1).trim());
    }
  }
  return { headers, body };
}

function parameter(value: string | undefined, key: string) {
  const match = new RegExp(
    `(?:^|;)\\s*${key}\\*?=\\s*("([^"]*)"|[^;\\s]+)`,
    'iu',
  ).exec(value ?? '');
  return match ? (match[2] ?? match[1]).replace(/^UTF-8''/iu, '') : null;
}

function bytesFrom(binary: string) {
  return Uint8Array.from(binary, (char) => char.charCodeAt(0) & 0xff);
}

function decodeCharset(binary: string, charset: string | null) {
  const label = (charset ?? 'utf-8').toLowerCase();
  try {
    return new TextDecoder(label).decode(bytesFrom(binary));
  } catch {
    return new TextDecoder('utf-8').decode(bytesFrom(binary));
  }
}

function quotedPrintable(text: string) {
  return text
    .replace(/=\r?\n/gu, '')
    .replace(/=([0-9A-F]{2})/giu, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
}

function base64(text: string) {
  try {
    return atob(text.replace(/\s+/gu, ''));
  } catch {
    return '';
  }
}

// RFC 2047 encoded words such as =?utf-8?Q?Gr=C3=BC=C3=9Fe?=.
export function decodeWords(value: string) {
  return value
    .replace(/\?=\s+=\?/gu, '?==?')
    .replace(
      /=\?([^?]+)\?([BQ])\?([^?]*)\?=/giu,
      (_, charset: string, encoding: string, text: string) =>
        decodeCharset(
          encoding.toUpperCase() === 'B'
            ? base64(text)
            : quotedPrintable(text.replace(/_/gu, ' ')),
          charset,
        ),
    );
}

function partText(part: Part) {
  const type = part.headers.get('content-type');
  const encoding = part.headers.get('content-transfer-encoding')?.toLowerCase();
  const binary =
    encoding === 'base64'
      ? base64(part.body)
      : encoding === 'quoted-printable'
        ? quotedPrintable(part.body)
        : part.body;
  return decodeCharset(binary, parameter(type, 'charset'));
}

function fileName(part: Part) {
  const name =
    parameter(part.headers.get('content-disposition'), 'filename') ??
    parameter(part.headers.get('content-type'), 'name');
  return name ? decodeWords(decodeURIComponent(name)) : null;
}

// Headers, the plain-text body and attachment names. HTML bodies are not
// rendered; a mail without a plain-text part shows no body.
export function parseMail(raw: string): MailPreview | null {
  const message = splitPart(raw);
  if (!message.headers.has('from') && !message.headers.has('subject'))
    return null;
  const header = (name: string) => decodeWords(message.headers.get(name) ?? '');
  let body: string | null = null;
  const attachments: string[] = [];
  const visit = (part: Part, depth: number) => {
    const type = (
      part.headers.get('content-type') ?? 'text/plain'
    ).toLowerCase();
    const boundary = parameter(part.headers.get('content-type'), 'boundary');
    if (type.startsWith('multipart/') && boundary && depth < 4) {
      const pieces = part.body.split(`--${boundary}`).slice(1);
      for (const piece of pieces) {
        if (piece.startsWith('--')) break;
        visit(splitPart(piece.replace(/^\r?\n/u, '')), depth + 1);
      }
      return;
    }
    const name = fileName(part);
    const attached = /^attachment/iu.test(
      part.headers.get('content-disposition') ?? '',
    );
    if (name || attached) {
      attachments.push(name ?? type.split(';')[0]);
      return;
    }
    if (body === null && type.startsWith('text/plain')) body = partText(part);
  };
  visit(message, 0);
  return {
    from: header('from'),
    to: header('to'),
    subject: header('subject'),
    date: message.headers.get('date') ?? '',
    body,
    attachments,
  };
}
