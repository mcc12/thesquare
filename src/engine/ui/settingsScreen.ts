import { defaultSettings, textSizes, volumeSteps, type Settings, type TextSize } from '../persist/settings';
import type { Localizer } from './i18n/localizer';
import { buttonItem, rowItem, stepperItem, textItem } from './kit/items';
import type { ScreenHandle, Screens } from './kit/screens';
import { theme } from './kit/theme';
import { languageRow } from './languageRow';

/** Language, text size, sound and captions. `changed` applies and saves what was chosen. */
export function openSettingsScreen(screens: Screens, localizer: Localizer, settings: Settings, changed: () => void): void {
  const sizes = Object.keys(textSizes) as TextSize[];
  const change = (next: Partial<Settings>): void => {
    Object.assign(settings, next);
    changed();
    handle.refresh();
  };
  const handle: ScreenHandle = screens.open({
    build: () => {
      const size = settings.textSize ?? defaultSettings.textSize;
      const volume = settings.volume ?? defaultSettings.volume;
      const captions = settings.soundCaptions ?? defaultSettings.soundCaptions;
      /** Moves along a list, stopping at its ends. */
      const along = <T>(list: readonly T[], value: T, step: number): T =>
        list[Math.min(list.length - 1, Math.max(0, list.indexOf(value) + step))]!;
      return {
        title: localizer.format('settings'),
        body: [
          textItem(localizer.format('pause-language'), { color: theme.muted }),
          languageRow(localizer),
          // Side by side when there's room, so it all fits on a phone held sideways.
          rowItem(
            [
              stepperItem({
                name: 'text-size',
                label: localizer.format('setting-text-size', { size }),
                onStep: (step) => change({ textSize: along(sizes, size, step) }),
              }),
              stepperItem({
                name: 'volume',
                label: localizer.format('setting-volume', { volume }),
                onStep: (step) => change({ volume: along<number>(volumeSteps, volume, step) }),
              }),
            ],
            240,
          ),
          buttonItem({
            label: localizer.format('setting-captions', { state: captions ? 'on' : 'off' }),
            name: 'sound-captions',
            selected: captions,
            onTap: () => change({ soundCaptions: !captions }),
          }),
        ],
        footer: [buttonItem({ label: localizer.format('close'), name: 'settings-close', onTap: () => handle.close() })],
      };
    },
    dismiss: () => handle.close(),
    maxWidth: 560,
  });
}
