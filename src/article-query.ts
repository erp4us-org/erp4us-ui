// Deliberate read-only allowlist from master-data Article v1 discovery metadata.
// The owning service remains authoritative for authorization and exact matching.
export type ArticleQuery = { kind: 'sku' | 'name'; value: string };

export function exactArticleName(value: string): ArticleQuery | null {
  if (
    Array.from(value).length > 120 ||
    !/\P{White_Space}/u.test(value) ||
    /[\u0000-\u001f\u007f]/u.test(value)
  )
    return null;
  return { kind: 'name', value };
}

export function parseArticleContinuation(input: string): string | null {
  const match =
    /^(?:Only article no\.|Nur Artikelnummer|Only SKU|Nur SKU) ([A-Za-z0-9-]{1,32})$/i.exec(
      input.trim(),
    );
  return match?.[1].toUpperCase() ?? null;
}

const namePrefixes = [
  'find article named',
  'show articles named',
  'finde artikel mit bezeichnung',
  'zeige artikel namens',
];
const skuPrefixes = [
  'find article with sku',
  'show me the article with sku',
  'find product by sku',
  'show product',
  'finde artikel mit sku',
  'zeige mir den artikel mit sku',
  'finde produkt nach sku',
  'zeige produkt',
];
const shortSkuPrefixes = ['find article', 'finde artikel'];

export function missingArticleQueryField(
  input: string,
): ArticleQuery['kind'] | null {
  const phrase = input
    .trim()
    .replace(/\?$/u, '')
    .trimEnd()
    .replace(/\s+/gu, ' ')
    .toLowerCase();
  if (namePrefixes.includes(phrase.replace(/ ""$/u, ''))) return 'name';
  if (skuPrefixes.includes(phrase) || shortSkuPrefixes.includes(phrase))
    return 'sku';
  return null;
}

function stripPrefix(text: string, prefixes: string[]): string | null {
  for (const prefix of prefixes) {
    const pattern = new RegExp(
      '^' + prefix.replaceAll(' ', '\\s+') + '\\s+',
      'iu',
    );
    const match = pattern.exec(text);
    if (match) return text.slice(match[0].length).trim();
  }
  return null;
}

export function parseArticleQuery(
  input: string,
  { allowBareSku = true } = {},
): ArticleQuery | null {
  if (input.length > 320) return null;
  const text = input.trim();
  const raw = stripPrefix(text, namePrefixes);
  if (raw !== null) {
    if (raw.startsWith('"') !== raw.endsWith('"')) return null;
    return exactArticleName(raw.startsWith('"') ? raw.slice(1, -1) : raw);
  }
  const clean = text.replace(/\?$/u, '').trimEnd();
  const shortSku = stripPrefix(clean, shortSkuPrefixes);
  if (shortSku && /^(?:named|with|mit)$/iu.test(shortSku)) return null;
  const sku =
    stripPrefix(clean, skuPrefixes) ?? shortSku ?? (allowBareSku ? clean : '');
  return /^[A-Za-z0-9-]{1,32}$/.test(sku)
    ? { kind: 'sku', value: sku.toUpperCase() }
    : null;
}
