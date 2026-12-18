export const mailPermissions: string[];
export function mailPermission(method: string, path: string): string[] | null;
export function createMailScenario(today: string): (
  method: string,
  path: string,
  query: URLSearchParams,
  body?: unknown,
) =>
  | { status: number; json?: unknown; file?: undefined }
  | {
      status: number;
      json?: undefined;
      file: { name: string; type: string; body: string };
    };
