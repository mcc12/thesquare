import type { Localizer, MessageArgs } from '../i18n/localizer';
import { buttonItem, rowItem, textItem } from './items';
import type { ScreenHandle, Screens } from './screens';

export interface ConfirmOptions {
  /** Message IDs. */
  readonly title: string;
  readonly body: string;
  readonly action: string;
  readonly args?: MessageArgs;
  readonly onConfirm: () => void;
}

/** Checks before doing something that can't be undone. */
export function openConfirm(screens: Screens, localizer: Localizer, { title, body, action, args, onConfirm }: ConfirmOptions): void {
  const handle: ScreenHandle = screens.open({
    build: () => ({
      title: localizer.format(title, args),
      body: [textItem(localizer.format(body, args))],
      footer: [
        rowItem([
          buttonItem({ label: localizer.format('cancel'), onTap: () => handle.close() }),
          buttonItem({
            label: localizer.format(action),
            onTap: () => {
              handle.close();
              onConfirm();
            },
          }),
        ]),
      ],
    }),
    dismiss: () => handle.close(),
  });
}
