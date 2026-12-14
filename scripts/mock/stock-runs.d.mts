export const stockRunPermissions: string[];
export function stockRunPermission(method: string, path: string): string[] | null;
export function createStockRunScenario(
  actor: string,
): (
  method: string,
  path: string,
  query: URLSearchParams,
  body: unknown,
) => { status: number; json: unknown };
