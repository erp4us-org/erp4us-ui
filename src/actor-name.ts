import type { Message } from './messages';

/** The display name an owner recorded with a work step (erp4us#699): what
 * the actor's sign-in token said when they did the step. Absent on older
 * steps and for tokens without a name; anything else is ignored rather
 * than shown. */
export function actorName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name && name.length <= 120 && !/\p{Cc}/u.test(name) ? name : null;
}

/** Who did a work step, for the vertical step bar: "by <name>" when the owner
 * recorded one, else "by you" or "by another user" from the actor ID;
 * nothing when the owner reports no actor. */
export function stepBy(
  t: (key: Message) => string,
  currentActor: string | null | undefined,
  id: string | null,
  name: string | null,
): string | undefined {
  if (name) return t('stepByName').replace('{name}', name);
  if (!id) return undefined;
  return currentActor && id.toLowerCase() === currentActor.toLowerCase()
    ? t('stepByYou')
    : t('stepByOther');
}
