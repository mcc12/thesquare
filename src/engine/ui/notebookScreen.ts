import type { Notebook } from '../notebook/notebook';
import type { TimeScale } from '../sim/time';
import type { Localizer } from './i18n/localizer';
import { buttonItem, noteItem, rowItem, textItem } from './kit/items';
import type { ScreenHandle, Screens } from './kit/screens';
import { theme } from './kit/theme';
import { notebookSections, type NotebookView } from './notebookSections';

/**
 * Returns a function that opens the notebook, which remembers how it was last viewed. `carried`
 * gives the names of what is in the detective's pockets, as message IDs.
 */
export function createNotebookScreen(
  screens: Screens,
  localizer: Localizer,
  notebook: Notebook,
  time: TimeScale,
  carried: () => readonly string[],
): () => void {
  let view: NotebookView = 'time';
  return () => {
    const toggle = (choice: NotebookView) =>
      buttonItem({
        label: localizer.format(`by-${choice}`),
        selected: view === choice,
        onTap: () => {
          view = choice;
          handle.refresh();
        },
      });
    const handle: ScreenHandle = screens.open({
      maxWidth: 560,
      build: () => {
        const sections = notebookSections(notebook, localizer, time, view);
        const items = carried();
        const pockets = items.length
          ? [
              textItem(localizer.format('notebook-carrying'), { bold: true, color: theme.accent }),
              ...items.map((name) => textItem(localizer.format(name))),
            ]
          : [];
        const notes = sections.flatMap(({ title, lines }) => [
          ...(title ? [textItem(title, { bold: true, color: theme.accent })] : []),
          ...lines.map((line) =>
            noteItem({
              ...line,
              onPin: () => {
                notebook.pin(line.id, !line.pinned);
                handle.refresh();
              },
              onStrike: () => {
                notebook.strike(line.id, !line.struck);
                handle.refresh();
              },
            }),
          ),
        ]);
        return {
          title: localizer.format('notebook'),
          body: [...pockets, ...(notes.length ? notes : [textItem(localizer.format('notebook-empty'), { color: theme.muted })])],
          footer: [
            rowItem(
              [toggle('time'), toggle('person'), buttonItem({ label: localizer.format('close'), onTap: () => handle.close() })],
              90,
            ),
          ],
        };
      },
      dismiss: () => handle.close(),
    });
  };
}
