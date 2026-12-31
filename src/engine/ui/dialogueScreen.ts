import type { Conversation } from '../dialogue/conversation';
import type { Localizer } from './i18n/localizer';
import { buttonItem, textItem } from './kit/items';
import type { ScreenHandle, Screens } from './kit/screens';

/** A conversation at the bottom of the screen, so whoever is talking stays in view above it. */
export function openDialogue(screens: Screens, localizer: Localizer, conversation: Conversation): void {
  const handle: ScreenHandle = screens.open({
    placement: 'bottom',
    maxWidth: 560,
    dim: 0.3,
    build: () => ({
      title: localizer.format(`person-${conversation.npc}`),
      body: [
        ...(conversation.line ? [textItem(localizer.format(conversation.line), { size: 17 })] : []),
        ...conversation.choices().map((option) => {
          const text = localizer.format(option.text);
          return buttonItem({
            label: option.minutes ? localizer.format('option-cost', { label: text, minutes: option.minutes }) : text,
            onTap: () => {
              conversation.choose(option);
              if (conversation.line === null) handle.close();
              else handle.refresh();
            },
          });
        }),
      ],
      footer: [buttonItem({ label: localizer.format('goodbye'), onTap: () => handle.close() })],
    }),
    dismiss: () => handle.close(),
  });
}
