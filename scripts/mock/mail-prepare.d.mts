export function prepareQuestion(
  text: string,
): { id: string; german: boolean } | null;
export function prepareFromMail(
  mail: unknown,
  german: boolean,
): {
  answer: string;
  proposal?: Record<string, unknown> & { permission: string };
  confirm?: unknown;
};
export function prepareAnswer(
  prepared: ReturnType<typeof prepareFromMail>,
  allowed: (permission: string) => boolean,
): { proposal: Record<string, unknown> | null; body: Record<string, unknown> };
