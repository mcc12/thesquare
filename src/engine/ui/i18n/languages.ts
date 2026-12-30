/** Languages the game ships in. English is the fallback. */
export const languages = ['en', 'de', 'cy'] as const;

export type Language = (typeof languages)[number];

export const fallbackLanguage: Language = 'en';

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (languages as readonly string[]).includes(value);
}

/** Returns the first supported language in the browser's preference order, matching on the primary subtag (`de-AT` is `de`). */
export function detectLanguage(preferences: readonly string[]): Language {
  for (const tag of preferences) {
    const primary = tag.split(/[-_]/)[0]?.toLowerCase();
    if (isLanguage(primary)) {
      return primary;
    }
  }
  return fallbackLanguage;
}

export function nextLanguage(language: Language): Language {
  return languages[(languages.indexOf(language) + 1) % languages.length];
}
