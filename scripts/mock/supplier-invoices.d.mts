export const supplierInvoicePermissions: string[];
export function supplierInvoicePermission(
  method: string,
  path: string,
): string[] | null;
export function createSupplierInvoiceScenario(
  today: string,
  supplier: { id: string; code: string; name: string },
  bought: { name: string; sku: string },
  session: { actor_id: string; display_name: string },
): {
  original(path: string): { name: string; type: string; body: unknown } | null;
  handle(
    method: string,
    path: string,
    query: URLSearchParams,
    body?: unknown,
  ): { status: number; json?: unknown; problem?: boolean };
};
