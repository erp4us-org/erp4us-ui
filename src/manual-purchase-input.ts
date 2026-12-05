export function boundedManualPurchaseText(text: string): boolean {
  return (
    !!text.trim() &&
    new TextEncoder().encode(text).length <= 560 &&
    !/\p{Cc}/u.test(text)
  );
}

export function shortPurchaseInput(text: string) {
  const match = /^(?:Order|Bestelle) ([1-9][0-9]{0,5}) (\S.*)$/u.exec(text);
  if (!match) return null;
  const name = match[2].trimEnd();
  // Leave the long forms to the owner parser. Do not treat fragments of
  // those forms, or an explicit choice between names, as an exact name.
  if (
    /^(?:new|neue) | for the machine\.?$| für die Maschine\.?$|\s(?:or|oder)\s|\s(?:and|und) [0-9]/iu.test(
      name,
    ) ||
    Array.from(name).length > 120
  )
    return null;
  return { kind: 'exact_name', name, quantity: Number(match[1]) } as const;
}
