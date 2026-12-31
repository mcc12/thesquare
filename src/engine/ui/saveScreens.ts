import { manualSlots, type SaveGame, type SlotContents, type SlotId } from '../persist/saves';
import type { Localizer, MessageArgs } from './i18n/localizer';
import { openConfirm } from './kit/confirm';
import { buttonItem, textItem } from './kit/items';
import type { ScreenHandle, Screens } from './kit/screens';
import { theme } from './kit/theme';

export interface SaveSlots {
  read(slot: SlotId): SlotContents;
  /** Whether this game can carry on from a save. */
  canLoad(game: SaveGame): boolean;
  /** Saves the game in progress. Returns false if the browser would not store it. */
  save(slot: SlotId): boolean;
  load(game: SaveGame): void;
}

/** What a saved game was, such as who, where and which loop. */
export function saveDetail(localizer: Localizer, game: SaveGame): string {
  return localizer.format('slot-detail', {
    name: game.detective.name || localizer.format('default-name'),
    level: localizer.format(`level-${game.level}`),
    loop: game.loop,
  });
}

function slotLabel(localizer: Localizer, slot: SlotId, contents: SlotContents): string {
  const name = slot === 'auto' ? localizer.format('slot-auto') : localizer.format('slot-name', { slot: Number(slot) });
  if (contents === null) return `${name}\n${localizer.format('slot-empty')}`;
  if (contents === 'unreadable') return `${name}\n${localizer.format('slot-unreadable')}`;
  return `${name}\n${saveDetail(localizer, contents)}`;
}

export function openSaveScreen(screens: Screens, localizer: Localizer, slots: SaveSlots): void {
  let status: { id: string; args?: MessageArgs } | null = null;
  const save = (slot: SlotId): void => {
    status = slots.save(slot) ? { id: 'save-done', args: { slot: Number(slot) } } : { id: 'save-failed' };
    handle.refresh();
  };
  const handle: ScreenHandle = screens.open({
    build: () => ({
      title: localizer.format('save-game'),
      body: manualSlots.map((slot) => {
        const contents = slots.read(slot);
        return buttonItem({
          label: slotLabel(localizer, slot, contents),
          onTap: () => {
            if (contents === null) save(slot);
            else {
              openConfirm(screens, localizer, {
                title: 'replace-title',
                body: 'replace-body',
                action: 'replace',
                args: { slot: Number(slot) },
                onConfirm: () => save(slot),
              });
            }
          },
        });
      }),
      footer: [
        ...(status ? [textItem(localizer.format(status.id, status.args), { color: theme.accent })] : []),
        buttonItem({ label: localizer.format('back'), onTap: () => handle.close() }),
      ],
    }),
    dismiss: () => handle.close(),
  });
}

/** `onLoad` runs just before the game is loaded, to close whatever opened this. */
export function openLoadScreen(
  screens: Screens,
  localizer: Localizer,
  slots: SaveSlots,
  onLoad: () => void,
  /** Whether there is a game in progress that loading would lose. */
  playing = true,
): void {
  const handle: ScreenHandle = screens.open({
    build: () => ({
      title: localizer.format('load-game'),
      body: (['auto', ...manualSlots] as const).map((slot) => {
        const contents = slots.read(slot);
        const game = contents !== null && contents !== 'unreadable' && slots.canLoad(contents) ? contents : null;
        const load = (): void => {
          handle.close();
          onLoad();
          slots.load(game!);
        };
        return buttonItem({
          label: slotLabel(localizer, slot, contents),
          disabled: !game,
          onTap: playing
            ? () => openConfirm(screens, localizer, { title: 'load-title', body: 'load-body', action: 'load', onConfirm: load })
            : load,
        });
      }),
      footer: [buttonItem({ label: localizer.format('back'), onTap: () => handle.close() })],
    }),
    dismiss: () => handle.close(),
  });
}
