import type { InputKind } from '../input/inputKind';
import { chosen, cycleChoice, figureLook, partNames, type FigureLook } from '../persist/appearance';
import { cleanText, maxFormLength, maxNameLength } from '../persist/names';
import { pronounSets, type DetectiveProfile } from '../persist/profile';
import { customForms, verbsAgree } from './i18n/detectiveArgs';
import type { Localizer } from './i18n/localizer';
import { buttonItem, rowItem, stepperItem, textFieldItem, textItem, type Item } from './kit/items';
import type { Picture, ScreenHandle, Screens } from './kit/screens';
import { theme } from './kit/theme';
import type { TextEntry } from './textEntry';

export interface CharacterScreenOptions {
  readonly profile: DetectiveProfile;
  /** `create` starts a new game; `edit` changes the detective mid-game. */
  readonly mode: 'create' | 'edit';
  readonly textEntry: TextEntry;
  readonly preview: Picture & { dress(look: FigureLook): void };
  readonly input: () => InputKind;
  readonly onDone: (profile: DetectiveProfile) => void;
}

/** Choosing the detective's name, pronouns and look (technical spec section 10). Changes apply on Done. */
export function openCharacterScreen(
  screens: Screens,
  localizer: Localizer,
  { profile, mode, textEntry, preview, input, onDone }: CharacterScreenOptions,
): void {
  let draft = profile;
  const change = (next: Partial<DetectiveProfile>): void => {
    draft = { ...draft, ...next };
    preview.dress(figureLook(draft.appearance));
    handle.refresh();
  };
  const custom = (): NonNullable<DetectiveProfile['custom']> =>
    draft.custom?.language === localizer.language ? draft.custom : { language: localizer.language, forms: {}, plural: false };

  /** A box that opens the keyboard when tapped, updating the draft as the player types. */
  const field = (name: string, value: string, placeholder: string, max: number, store: (value: string) => void): Item => {
    const item = textFieldItem({
      name,
      value,
      placeholder,
      onTap: () => {
        let current = value;
        textEntry.open(current, max, {
          onInput: (next) => {
            current = next;
            store(next);
            item.show(next, true);
          },
          onClose: () => {
            value = current;
            if (!item.view.destroyed) item.show(current, false);
          },
        });
        item.show(current, true);
        // Keeps it above an on-screen keyboard.
        if (input() === 'touch') handle.scrollToTop(item.view);
      },
    });
    return item;
  };

  const heading = (id: string): Item => textItem(localizer.format(id), { bold: true });
  const small = (text: string): Item => textItem(text, { size: 13, color: theme.muted });

  const customItems = (): Item[] => {
    const current = custom();
    const forms = customForms[localizer.language].flatMap((form) => [
      small(localizer.format(`form-${form}`)),
      field(
        `form-${form}`,
        current.forms[form] ?? '',
        '',
        maxFormLength,
        (value) => (draft = { ...draft, custom: { ...custom(), forms: { ...custom().forms, [form]: value } } }),
      ),
    ]);
    if (!verbsAgree[localizer.language]) return [small(localizer.format('custom-hint')), ...forms];
    const verbs = rowItem(
      [false, true].map((plural) =>
        buttonItem({
          label: localizer.format(plural ? 'verbs-plural' : 'verbs-singular'),
          name: plural ? 'verbs-plural' : 'verbs-singular',
          selected: current.plural === plural,
          onTap: () => change({ custom: { ...custom(), plural } }),
        }),
      ),
    );
    return [small(localizer.format('custom-hint')), ...forms, small(localizer.format('custom-verbs')), verbs];
  };

  const handle: ScreenHandle = screens.open({
    placement: 'side',
    picture: preview,
    dim: 0.85,
    build: () => {
      textEntry.close();
      return {
        title: localizer.format('creation-title'),
        body: [
          heading('creation-name'),
          field('creation-name', draft.name, localizer.format('creation-name-hint', { input: input() }), maxNameLength, (name) => {
            draft = { ...draft, name };
          }),
          heading('creation-pronouns'),
          rowItem(
            pronounSets.map((pronouns) =>
              buttonItem({
                label: localizer.format(`pronouns-${pronouns}`),
                name: `pronouns-${pronouns}`,
                selected: draft.pronouns === pronouns,
                onTap: () => change({ pronouns }),
              }),
            ),
            120,
          ),
          ...(draft.pronouns === 'custom' ? customItems() : []),
          heading('creation-appearance'),
          ...partNames.map((part) => {
            const option = chosen(draft.appearance, part);
            return stepperItem({
              name: part,
              label: localizer.format('part-value', {
                part: localizer.format(`part-${part}`),
                value: localizer.format(`part-${part}-${option}`),
              }),
              onStep: (step) => change({ appearance: cycleChoice(draft.appearance, part, step) }),
            });
          }),
        ],
        footer: [
          rowItem(
            [
              buttonItem({ label: localizer.format('back'), name: 'creation-back', onTap: () => handle.close() }),
              buttonItem({
                label: localizer.format(mode === 'create' ? 'creation-begin' : 'creation-done'),
                name: 'creation-begin',
                onTap: () => {
                  handle.close();
                  onDone({ ...draft, name: cleanText(draft.name, maxNameLength).trimEnd() });
                },
              }),
            ],
            100,
          ),
        ],
      };
    },
    dismiss: () => handle.close(),
    closed: () => textEntry.close(),
  });
  preview.dress(figureLook(draft.appearance));
}
