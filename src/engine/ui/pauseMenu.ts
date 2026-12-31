import { languages } from './i18n/languages';
import type { Localizer } from './i18n/localizer';
import { openConfirm } from './kit/confirm';
import { buttonItem, rowItem, textItem } from './kit/items';
import type { ScreenHandle, Screens } from './kit/screens';
import { theme } from './kit/theme';
import { openLoadScreen, openSaveScreen, type SaveSlots } from './saveScreens';

export interface PauseActions {
  readonly openNotebook: () => void;
  readonly slots: SaveSlots;
  /** Winds the watch early, ending the loop. */
  readonly onWind: () => void;
}

/** Time stands still while this is open. */
export function openPauseMenu(screens: Screens, localizer: Localizer, { openNotebook, slots, onWind }: PauseActions): void {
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
          90,
        ),
        rowItem(
          [
            buttonItem({ label: localizer.format('notebook'), onTap: openNotebook }),
            buttonItem({ label: localizer.format('save-game'), onTap: () => openSaveScreen(screens, localizer, slots) }),
            buttonItem({
              label: localizer.format('load-game'),
              onTap: () => openLoadScreen(screens, localizer, slots, () => handle.close()),
            }),
            buttonItem({
              label: localizer.format('wind-watch'),
              onTap: () =>
                openConfirm(screens, localizer, {
                  title: 'wind-early-title',
                  body: 'wind-early-body',
                  action: 'wind-watch',
                  onConfirm: () => {
                    handle.close();
                    onWind();
                  },
                }),
            }),
          ],
          145,
        ),
      ],
      footer: [buttonItem({ label: localizer.format('resume'), onTap: () => handle.close() })],
    }),
    dismiss: () => handle.close(),
  });
}
