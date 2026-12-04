// Deliberate read-only allowlist from master-data Article v1 discovery metadata.
// The owning service remains authoritative for authorization and exact matching.
export type ArticleQuery = { kind: 'sku' | 'name'; value: string };

export function parseArticleQuery(input: string): ArticleQuery | null {
  if (input.length > 320) return null;
  const text = input.trim();
  const named = /^(find article named|show articles named|finde artikel mit bezeichnung|zeige artikel namens)\s+(.+)$/iu.exec(
    text,
  );
  if (named) {
    const raw = named[2].trim();
    if (raw.startsWith('"') !== raw.endsWith('"')) return null;
    const value = raw.startsWith('"') ? raw.slice(1, -1) : raw;
    return Array.from(value).length <= 120 &&
      /\P{White_Space}/u.test(value) &&
      !/[\u0000-\u001f\u007f]/u.test(value)
      ? { kind: 'name', value }
      : null;
  }
  const sku = text
    .replace(/\?$/u, '')
    .replace(
      /^(find article with sku|show me the article with sku|find product by sku|show product|finde artikel mit sku|zeige mir den artikel mit sku|finde produkt nach sku|zeige produkt)\s+/iu,
      '',
    )
    .trim();
  return /^[A-Za-z0-9-]{1,32}$/.test(sku)
    ? { kind: 'sku', value: sku.toUpperCase() }
    : null;
}
