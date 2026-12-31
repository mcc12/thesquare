import type { Localizer } from './i18n/localizer';
import { buttonItem, rowItem, textItem } from './kit/items';
import type { ScreenHandle, Screens } from './kit/screens';

export interface WaitChoice {
  /** The time to wait for, as shown on the clock. */
  readonly clock: string;
  readonly onTap: () => void;
}

/** Offers times to wait until. */
export function openWaitMenu(screens: Screens, localizer: Localizer, choices: readonly WaitChoice[]): void {
  const handle: ScreenHandle = screens.open({
    build: () => ({
      title: localizer.format('wait-title'),
      body: [
        rowItem(
          choices.map(({ clock, onTap }) =>
            buttonItem({
              label: clock,
              onTap: () => {
                handle.close();
                onTap();
              },
            }),
          ),
          90,
        ),
      ],
      footer: [buttonItem({ label: localizer.format('cancel'), onTap: () => handle.close() })],
    }),
    dismiss: () => handle.close(),
  });
}

/** Shown when a loop ends. There is nothing to do but wind the watch and go again. */
export function openResetScreen(screens: Screens, localizer: Localizer, start: string, onWind: () => void): void {
  const handle: ScreenHandle = screens.open({
    build: () => ({
      title: localizer.format('reset-title'),
      body: [textItem(localizer.format('reset-body', { start }))],
      footer: [
        buttonItem({
          label: localizer.format('wind-watch'),
          onTap: () => {
            handle.close();
            onWind();
          },
        }),
      ],
    }),
    dim: 0.85,
  });
}

/** Checks before ending a loop early. */
export function confirmWind(screens: Screens, localizer: Localizer, onWind: () => void): void {
  const handle: ScreenHandle = screens.open({
    build: () => ({
      title: localizer.format('wind-early-title'),
      body: [textItem(localizer.format('wind-early-body'))],
      footer: [
        rowItem([
          buttonItem({ label: localizer.format('cancel'), onTap: () => handle.close() }),
          buttonItem({
            label: localizer.format('wind-watch'),
            onTap: () => {
              handle.close();
              onWind();
            },
          }),
        ]),
      ],
    }),
    dismiss: () => handle.close(),
  });
}
