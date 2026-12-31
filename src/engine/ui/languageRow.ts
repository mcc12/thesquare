import { languages } from './i18n/languages';
import type { Localizer } from './i18n/localizer';
import { buttonItem, rowItem, type Item } from './kit/items';

/** A button for each language, each in its own language. */
export function languageRow(localizer: Localizer): Item {
  return rowItem(
    languages.map((language) =>
      buttonItem({
        label: localizer.formatIn(language, 'language-name'),
        selected: language === localizer.language,
        onTap: () => localizer.setLanguage(language),
      }),
    ),
    90,
  );
}
