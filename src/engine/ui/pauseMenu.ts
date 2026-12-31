import { languages } from './i18n/languages';
import type { Localizer } from './i18n/localizer';
import { buttonItem, rowItem, textItem } from './kit/items';
import type { ScreenHandle, Screens } from './kit/screens';
import { theme } from './kit/theme';
import { confirmWind } from './loopScreens';

/** Time stands still while this is open. Saves and the notebook join it later in milestone 4. */
export function openPauseMenu(screens: Screens, localizer: Localizer, onWind: () => void): void {
  const handle: ScreenHandle = screens.open({
    build: () => ({
      title: localizer.format('pause-title'),
      body: [
        textItem(localizer.format('pause-language'), { color: theme.muted }),
        rowItem(
          languages.map((language) =>
            buttonItem({
              label: localizer.formatIn(language, 'language-name'),
              selected: language === localizer.language,
              onTap: () => localizer.setLanguage(language),
            }),
          ),
        ),
        buttonItem({
          label: localizer.format('wind-watch'),
          onTap: () =>
            confirmWind(screens, localizer, () => {
              handle.close();
              onWind();
            }),
        }),
      ],
      footer: [buttonItem({ label: localizer.format('resume'), onTap: () => handle.close() })],
    }),
    dismiss: () => handle.close(),
  });
}
