import { inject, Injectable } from '@angular/core';
import { ArticleApi, isArticleId } from './article-api';
import { readBoundedJson } from './bounded-json';

interface StockUnit {
  unit: string;
  increment: string;
}

interface TradeUnit extends StockUnit {
  stock_per_unit: string;
}

interface PackPin {
  rule_id: string;
  revision: number;
}

export interface ArticleUnitRoles {
  revision: number;
  stock: StockUnit;
  purchase: TradeUnit;
  sales: TradeUnit;
  purchase_pack_rule?: PackPin;
}

export interface ReviseArticleUnitRoles {
  expected_revision: number;
  stock: StockUnit;
  purchase?: { pack_rule_revision: number; increment: string };
  sales?: TradeUnit;
}

export interface ArticlePackRule extends PackPin {
  purchase_unit: string;
  stock_per_purchase: { unit: string; value: string };
}

type OwnerResult<T> =
  | { kind: 'ready'; value: T }
  | { kind: 'missing' | 'denied' | 'unavailable' | 'conflict' | 'invalid' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isRevision(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 2147483647
  );
}

function isUnitCode(value: unknown): value is string {
  return (
    typeof value === 'string' && /^[A-Z][A-Z0-9-]{0,15}(?![\s\S])/.test(value)
  );
}

export function isPositiveUnitDecimal(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value !== '0' &&
    /^(0|[1-9][0-9]{0,17})(\.[0-9]{0,5}[1-9])?(?![\s\S])/.test(value)
  );
}

function isStockUnit(value: unknown): value is StockUnit {
  return (
    isRecord(value) &&
    isUnitCode(value['unit']) &&
    isPositiveUnitDecimal(value['increment'])
  );
}

function isTradeUnit(value: unknown): value is TradeUnit {
  return (
    isStockUnit(value) &&
    'stock_per_unit' in value &&
    isPositiveUnitDecimal(value.stock_per_unit)
  );
}

function isPackPin(value: unknown): value is PackPin {
  return (
    isRecord(value) &&
    typeof value['rule_id'] === 'string' &&
    isArticleId(value['rule_id']) &&
    isRevision(value['revision'])
  );
}

function inheritsStock(trade: TradeUnit, stock: StockUnit): boolean {
  return (
    trade.unit === stock.unit &&
    trade.increment === stock.increment &&
    trade.stock_per_unit === '1'
  );
}

function decodeRoles(
  value: Record<string, unknown>,
  id: string,
): ArticleUnitRoles | null {
  const { article_id, revision, stock, purchase, sales, purchase_pack_rule } =
    value;
  if (
    article_id !== id ||
    !isRevision(revision) ||
    !isStockUnit(stock) ||
    !isTradeUnit(purchase) ||
    !isTradeUnit(sales) ||
    (purchase_pack_rule !== undefined && !isPackPin(purchase_pack_rule))
  )
    return null;
  // The view labels effective defaults as inherited. Reject contradictory evidence.
  if (
    (purchase_pack_rule
      ? purchase.unit === stock.unit
      : !inheritsStock(purchase, stock)) ||
    (sales.unit === stock.unit && !inheritsStock(sales, stock))
  )
    return null;
  return { revision, stock, purchase, sales, purchase_pack_rule };
}

export function matchesUnitRoleChange(
  roles: ArticleUnitRoles,
  command: ReviseArticleUnitRoles,
): boolean {
  const sales = command.sales;
  return (
    roles.revision === command.expected_revision + 1 &&
    roles.stock.unit === command.stock.unit &&
    roles.stock.increment === command.stock.increment &&
    roles.purchase_pack_rule?.revision ===
      command.purchase?.pack_rule_revision &&
    (!command.purchase ||
      roles.purchase.increment === command.purchase.increment) &&
    (sales
      ? roles.sales.unit === sales.unit &&
        roles.sales.increment === sales.increment &&
        roles.sales.stock_per_unit === sales.stock_per_unit
      : inheritsStock(roles.sales, roles.stock))
  );
}

@Injectable({ providedIn: 'root' })
export class ArticleUnitRolesApi {
  private readonly session = inject(ArticleApi);

  allowed(permission: 'read' | 'write' | 'unit' | 'pack'): boolean {
    const grant = {
      read: 'master-data.article-unit-roles.read',
      write: 'master-data.article-unit-roles.write',
      unit: 'master-data.unit.read',
      pack: 'master-data.article-pack-rule.read',
    }[permission];
    return (
      this.session.freshCredential() &&
      (this.session.grant()?.permissions.includes(grant) ?? false)
    );
  }

  read(id: string, signal: AbortSignal) {
    return this.request(
      'read',
      `/v1/articles/${id}/unit-roles`,
      id,
      signal,
      decodeRoles,
      'Article unit roles not found',
    );
  }

  save(id: string, command: ReviseArticleUnitRoles, signal: AbortSignal) {
    return this.request(
      'write',
      `/v1/articles/${id}/unit-roles`,
      id,
      signal,
      (value, articleId) => {
        const roles = decodeRoles(value, articleId);
        return roles && matchesUnitRoleChange(roles, command) ? roles : null;
      },
      undefined,
      command,
    );
  }

  pack(id: string, signal: AbortSignal) {
    return this.request<ArticlePackRule>(
      'pack',
      `/v1/articles/${id}/purchase-pack-rule`,
      id,
      signal,
      (value, articleId) => {
        const { article_id, purchase_unit, stock_per_purchase } = value;
        if (
          article_id !== articleId ||
          !isPackPin(value) ||
          !isUnitCode(purchase_unit) ||
          !isRecord(stock_per_purchase) ||
          !isUnitCode(stock_per_purchase['unit']) ||
          !isPositiveUnitDecimal(stock_per_purchase['value'])
        )
          return null;
        return {
          rule_id: value.rule_id,
          revision: value.revision,
          purchase_unit,
          stock_per_purchase: {
            unit: stock_per_purchase['unit'],
            value: stock_per_purchase['value'],
          },
        };
      },
      'Article pack rule not found',
    );
  }

  unit(id: string, signal: AbortSignal) {
    return this.request(
      'unit',
      `/v1/units/${id}`,
      id,
      signal,
      (value, unitId) =>
        value['id'] === unitId &&
        value['schema_version'] === 1 &&
        isUnitCode(value['code'])
          ? value['code']
          : null,
      'Unit not found',
    );
  }

  private async request<T>(
    permission: Parameters<ArticleUnitRolesApi['allowed']>[0],
    path: string,
    id: string,
    signal: AbortSignal,
    decode: (body: Record<string, unknown>, id: string) => T | null,
    missingDetail?: string,
    command?: ReviseArticleUnitRoles,
  ): Promise<OwnerResult<T>> {
    const scope = this.session.grant();
    if (
      !scope ||
      !this.allowed(permission) ||
      !this.session.credentialStillCurrent()
    )
      return { kind: 'denied' };
    if (!isArticleId(id)) return { kind: 'invalid' };
    try {
      const response = await fetch(path, {
        method: command ? 'POST' : 'GET',
        headers: {
          ...this.session.requestHeaders(),
          ...(command ? { 'Content-Type': 'application/json' } : {}),
        },
        body: command ? JSON.stringify(command) : undefined,
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      });
      if (response.status === 401 || response.status === 403)
        return { kind: 'denied' };
      if (command && response.status === 409) return { kind: 'conflict' };
      if (command && response.status === 422) return { kind: 'invalid' };
      if (
        response.status === 404 &&
        missingDetail &&
        response.headers.get('Content-Type')?.split(';')[0] ===
          'application/problem+json'
      ) {
        const problem = await readBoundedJson(response, 4096);
        if (
          isRecord(problem) &&
          problem['status'] === 404 &&
          problem['detail'] === missingDetail
        )
          return { kind: 'missing' };
      }
      if (response.status !== (command ? 201 : 200))
        return { kind: 'unavailable' };
      const body = await readBoundedJson(response, 4096);
      if (
        !isRecord(body) ||
        body['tenant_id'] !== scope.tenant_id ||
        body['organization_id'] !== scope.organization_id
      )
        return { kind: 'unavailable' };
      const value = decode(body, id.toLowerCase());
      return value === null
        ? { kind: 'unavailable' }
        : { kind: 'ready', value };
    } catch {
      return { kind: 'unavailable' };
    }
  }
}
