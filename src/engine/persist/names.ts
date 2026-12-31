/** The longest detective name and custom pronoun form. */
export const maxNameLength = 20;
export const maxFormLength = 12;

// Latin letters the UI fonts cover, including German and Welsh ones, and what names are spelt with.
const nameCharacter = /[A-Za-zÀ-ÖØ-öø-ſẞẀ-ẅỲỳ '’.-]/;

/** Typed text with anything the fonts can't draw removed, cut to length. */
export function cleanText(text: string, maxLength: number): string {
  return [...text.normalize('NFC')]
    .filter((character) => nameCharacter.test(character))
    .join('')
    .trimStart()
    .slice(0, maxLength);
}
