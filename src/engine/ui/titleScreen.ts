import type { SaveGame } from '../persist/saves';
import type { Localizer } from './i18n/localizer';
import { openConfirm } from './kit/confirm';
import { buttonItem, textItem } from './kit/items';
import type { ScreenHandle, Screens } from './kit/screens';
import { theme } from './kit/theme';
import { languageRow } from './languageRow';
import { openLoadScreen, saveDetail, type SaveSlots } from './saveScreens';

export interface TitleActions {
  readonly slots: SaveSlots;
  readonly onContinue: (game: SaveGame) => void;
  /** Opens character creation; `started` closes the title once the new game begins. */
  readonly onNewGame: (started: () => void) => void;
  readonly openSettings: () => void;
}

/** Shown when the game opens: carry on, start anew or load, in any language. */
export function openTitleScreen(screens: Screens, localizer: Localizer, actions: TitleActions): void {
  const { slots, onContinue, onNewGame, openSettings } = actions;
  const handle: ScreenHandle = screens.open({
    build: () => {
      const auto = slots.read('auto');
      const resume = auto !== null && auto !== 'unreadable' && slots.canLoad(auto) ? auto : null;
      const newGame = (): void => onNewGame(() => handle.close());
      return {
        title: localizer.format('app-title'),
        body: [
          ...(resume
            ? [
                buttonItem({
                  label: `${localizer.format('title-continue')}\n${saveDetail(localizer, resume)}`,
                  name: 'title-continue',
                  onTap: () => {
                    handle.close();
                    onContinue(resume);
                  },
                }),
              ]
            : []),
          buttonItem({
            label: localizer.format('title-new'),
            name: 'title-new',
            onTap:
              auto === null
                ? newGame
                : () =>
                    openConfirm(screens, localizer, {
                      title: 'new-game-title',
                      body: 'new-game-body',
                      action: 'start',
                      onConfirm: newGame,
                    }),
          }),
          buttonItem({
            label: localizer.format('load-game'),
            name: 'title-load',
            onTap: () => openLoadScreen(screens, localizer, slots, () => handle.close(), false),
          }),
          languageRow(localizer),
          buttonItem({ label: localizer.format('settings'), name: 'title-settings', onTap: openSettings }),
          textItem(localizer.format('disclaimer'), { size: 13, color: theme.muted, align: 'center' }),
        ],
      };
    },
  });
}
