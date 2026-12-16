/** The display name an owner recorded with a work step (erp4us#699): what
 * the actor's sign-in token said when they did the step. Absent on older
 * steps and for tokens without a name; anything else is ignored rather
 * than shown. */
export function actorName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name && name.length <= 120 && !/\p{Cc}/u.test(name) ? name : null;
}
