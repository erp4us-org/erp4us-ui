export const kanbanPoint: string;
export function kanbanPermission(method: string, path: string): string | null;
export function createKanbanScenario(
  actor: string,
): (
  method: string,
  path: string,
  query: URLSearchParams,
  body?: unknown,
) => { status: number; json?: unknown };
