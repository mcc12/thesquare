import { groupByLanguage } from '../../engine/ui/i18n/messageFiles';

/** The Sixpenny Block's own messages, from `locales/<language>/*.ftl`. */
export const messages = groupByLanguage(
  import.meta.glob<string>('./locales/*/*.ftl', { query: '?raw', import: 'default', eager: true }),
);
