/**
 * @param {string} query
 * @param {readonly {id: string, sku: string, name: string}[]} matches
 */
export function articleAnswer(query, matches) {
  return {
    kind: 'assistant_answer',
    source: 'model',
    answer: matches.length
      ? matches.map(({ sku, name }) => `${sku} is ${name}.`).join(' ')
      : 'No matching Articles in the selected scope.',
    grounding: 'verified',
    steps: [
      {
        step: 1,
        tool: 'article_search',
        arguments: { query },
        evidence: '/v1/articles:search',
        outcome: matches.length ? 'found' : 'no_match',
        data_truncated: false,
        data: { matches, truncated: false },
      },
    ],
    usage: {
      model_calls: 2,
      tool_calls: 1,
      input_tokens: 0,
      output_tokens: 0,
      unreported_calls: 2,
      charged_micro_eur: 0,
    },
  };
}
