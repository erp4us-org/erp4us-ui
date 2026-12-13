export const partialOrder: {
  id: string;
  order_number: string;
  lines: { id: string; sku: string }[];
};
export function partialPermission(
  method: string,
  path: string,
  body: unknown,
): string | null;
export function createPartialScenario(
  actor: string,
): (
  method: string,
  path: string,
  query: URLSearchParams,
  body: unknown,
) => { status: number; json?: unknown };
