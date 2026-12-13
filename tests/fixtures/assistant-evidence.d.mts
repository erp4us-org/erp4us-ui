export function articleAnswer(
  query: string,
  matches: readonly { id: string; sku: string; name: string }[],
): {
  answer: string;
  steps: readonly [{ evidence: string; data: { matches: typeof matches } }];
};
