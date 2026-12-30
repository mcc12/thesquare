import { groupByLanguage } from './messageFiles';

/** The engine's own UI messages, from `engine/ui/locales/<language>/*.ftl`. */
export const engineMessages = groupByLanguage(
  import.meta.glob<string>('../locales/*/*.ftl', { query: '?raw', import: 'default', eager: true }),
);
