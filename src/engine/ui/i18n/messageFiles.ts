import { isLanguage, type Language } from './languages';
import type { MessageSources } from './localizer';

/**
 * Groups Fluent files by their language folder, for use with
 * `import.meta.glob('./locales/*\/*.ftl', { query: '?raw', import: 'default', eager: true })`.
 */
export function groupByLanguage(files: Record<string, string>): MessageSources {
  const sources: Record<Language, string[]> = { en: [], de: [], cy: [] };
  for (const [path, source] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    const language = path.split('/').at(-2);
    if (!isLanguage(language)) {
      throw new Error(`Message file ${path} is not in a language folder (en, de or cy)`);
    }
    sources[language].push(source);
  }
  return sources;
}
