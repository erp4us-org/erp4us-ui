import { readStock, stockDirectoryRead, pooled } from './article-insights-api';
import { purchaseOrderRead } from './article-api';
import { readBomArticle } from './bom-authoring-api';
import { readWhereUsed, type GrossNode } from './bom-analysis-api';
import type { BomOwner, BomReference } from './bom-explorer-api';
import { drawingKind } from './document-types';
import { documentGrants, listDocuments } from './documents-api';
import { readPurchaseDirectory } from './purchase-directory-api';

// Per-position facts for the BOM tree on the article page, each from its own
// owner and only with its own grant. A fact that cannot be read stays absent:
// the tree never shows a guessed status.

export type StockStatus = 'inStock' | 'onOrder' | 'short';

export interface PositionFacts {
  articleId?: string;
  drawing?: boolean;
  status?: StockStatus;
}

export function uniqueSkus(nodes: readonly GrossNode[]): string[] {
  const skus = new Set<string>();
  const walk = (list: readonly GrossNode[]) => {
    for (const node of list) {
      skus.add(node.sku);
      walk(node.children);
    }
  };
  walk(nodes);
  return [...skus];
}

// The total need of every bought part over all its positions.
export function partNeeds(nodes: readonly GrossNode[]): Map<string, bigint> {
  const needs = new Map<string, bigint>();
  const walk = (list: readonly GrossNode[]) => {
    for (const node of list) {
      if (node.kind === 'component')
        needs.set(
          node.sku,
          (needs.get(node.sku) ?? 0n) + BigInt(node.quantity),
        );
      walk(node.children);
    }
  };
  walk(nodes);
  return needs;
}

export function stockStatus(
  need: bigint,
  available: bigint,
  open: bigint | null,
): StockStatus | undefined {
  if (available >= need) return 'inStock';
  if (open === null) return 'short';
  return available + open >= need ? 'onOrder' : 'short';
}

// Pieces still open on issued purchase orders: ordered minus received.
async function openPieces(
  sku: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<bigint | null> {
  const read = await readPurchaseDirectory(
    headers,
    signal,
    { sku, state: 'issued' },
    null,
    25,
  );
  if (read.kind !== 'ready') return null;
  let open = 0n;
  for (const entry of read.items)
    for (const line of entry.order.lines) {
      if (line.sku !== sku) continue;
      const seen = entry.evidence.get(line.purchase_line_id);
      const received =
        seen?.state === 'observed' ? BigInt(seen.receivedPieces) : 0n;
      const rest = BigInt(line.pieces) - received;
      if (rest > 0n) open += rest;
    }
  return open;
}

export interface FactsAccess {
  owner: BomOwner;
  permissions: readonly string[];
}

export async function readPositionFacts(
  access: FactsAccess,
  tree: readonly GrossNode[],
  update: (sku: string, facts: PositionFacts) => void,
) {
  const { owner, permissions } = access;
  const has = (grant: string) => permissions.includes(grant);
  const skus = uniqueSkus(tree);
  const ids = new Map<string, string>();
  const tasks: Promise<unknown>[] = [];

  // Article IDs link each position to its article and its drawing.
  const articles = has('master-data.article.read')
    ? pooled(
        skus,
        4,
        (sku) => readBomArticle(owner, sku),
        (sku, result) => {
          if (!owner.current() || !('value' in result)) return;
          ids.set(sku, result.value.id.toLowerCase());
          update(sku, { articleId: result.value.id });
        },
      )
    : Promise.resolve();
  tasks.push(articles);

  if (has(documentGrants.read) && has(documentGrants.directory))
    tasks.push(
      (async () => {
        const drawn = new Set<string>();
        let cursor: string | undefined;
        for (let page = 0; page < 4; page++) {
          const result = await listDocuments(
            { category: drawingKind },
            owner.headers,
            owner.signal,
            cursor,
          );
          if (!result.ok) return;
          for (const document of result.value.items)
            for (const reference of document.references)
              if (reference.kind === 'article') drawn.add(reference.id);
          if (!result.value.nextCursor) break;
          cursor = result.value.nextCursor;
        }
        await articles;
        if (!owner.current()) return;
        for (const [sku, id] of ids)
          if (drawn.has(id)) update(sku, { drawing: true });
      })(),
    );

  if (has(stockDirectoryRead))
    tasks.push(
      (async () => {
        const needs = partNeeds(tree);
        if (!needs.size) return;
        const stock = await readStock(
          [...needs.keys()],
          owner.headers,
          owner.signal,
        );
        const short: string[] = [];
        for (const [sku, need] of needs) {
          const part = stock.get(sku);
          if (part?.state !== 'known') continue;
          const available = BigInt(part.value.available);
          if (available >= need) update(sku, { status: 'inStock' });
          else short.push(sku);
        }
        if (!owner.current()) return;
        if (!has(purchaseOrderRead)) {
          for (const sku of short) update(sku, { status: 'short' });
          return;
        }
        await pooled(
          short,
          4,
          (sku) => openPieces(sku, owner.headers, owner.signal),
          (sku, open) => {
            const part = stock.get(sku);
            if (!owner.current() || part?.state !== 'known') return;
            update(sku, {
              status: stockStatus(
                needs.get(sku) ?? 0n,
                BigInt(part.value.available),
                open,
              ),
            });
          },
        );
      })(),
    );
  await Promise.allSettled(tasks);
}

export interface UsedIn {
  parents: BomReference[];
  pieces: Map<string, number>;
  complete: boolean;
}

// The assemblies that use this article directly, up to a few pages.
export async function readUsedIn(
  owner: BomOwner,
  sku: string,
): Promise<UsedIn | null> {
  const parents = new Map<string, BomReference>();
  const pieces = new Map<string, number>();
  let after: string | null = null;
  for (let page = 0; page < 5; page++) {
    const result = await readWhereUsed(owner, { sku }, 'direct', '', after);
    if (!('value' in result)) return null;
    for (const row of result.value.items)
      if (row.kind === 'direct' && !parents.has(row.parent.sku)) {
        parents.set(row.parent.sku, row.parent);
        pieces.set(row.parent.sku, row.pieces);
      }
    if (!result.value.next)
      return { parents: [...parents.values()], pieces, complete: true };
    after = result.value.next;
  }
  return { parents: [...parents.values()], pieces, complete: false };
}
