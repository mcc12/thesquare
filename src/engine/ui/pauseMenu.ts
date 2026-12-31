import type { Localizer } from './i18n/localizer';
import { openConfirm } from './kit/confirm';
import { buttonItem, rowItem, textItem } from './kit/items';
import type { ScreenHandle, Screens } from './kit/screens';
import { theme } from './kit/theme';
import { languageRow } from './languageRow';
import { openLoadScreen, openSaveScreen, type SaveSlots } from './saveScreens';

export interface PauseActions {
  readonly openNotebook: () => void;
  /** Changes the detective's name, pronouns or look. */
  readonly openDetective: () => void;
  readonly slots: SaveSlots;
  readonly openSettings: () => void;
  /** Winds the watch early, ending the loop. */
  readonly onWind: () => void;
}

/** Time stands still while this is open. */
export function openPauseMenu(screens: Screens, localizer: Localizer, actions: PauseActions): void {
  const { openNotebook, openDetective, openSettings, slots, onWind } = actions;
  const handle: ScreenHandle = screens.open({
    build: () => ({
      title: localizer.format('pause-title'),
      body: [
        textItem(localizer.format('pause-language'), { color: theme.muted }),
        languageRow(localizer),
        rowItem(
          [
            buttonItem({ label: localizer.format('notebook'), onTap: openNotebook }),
            buttonItem({ label: localizer.format('detective'), name: 'pause-detective', onTap: openDetective }),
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
            buttonItem({ label: localizer.format('settings'), name: 'pause-settings', onTap: openSettings }),
          ],
          140,
        ),
      ],
      footer: [buttonItem({ label: localizer.format('resume'), onTap: () => handle.close() })],
    }),
    dismiss: () => handle.close(),
  });
}
