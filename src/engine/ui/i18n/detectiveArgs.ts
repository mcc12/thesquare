import type { DetectiveProfile } from '../../persist/profile';
import type { Language } from './languages';
import type { Localizer, MessageArgs } from './localizer';

/**
 * The pronoun forms a language's messages can use (technical spec section 10). `they` is the
 * subject, `them` the object (accusative in German), `themDative` the German dative and `their`
 * the possessive.
 */
export const pronounForms = ['they', 'them', 'themDative', 'their', 'theirs', 'themself'] as const;
export type PronounForm = (typeof pronounForms)[number];

/** The forms a player types for custom pronouns in each language. */
export const customForms: Readonly<Record<Language, readonly PronounForm[]>> = {
  en: ['they', 'them', 'their', 'theirs', 'themself'],
  de: ['they', 'them', 'themDative', 'their'],
  cy: ['they', 'their'],
};

/** Whether the language's verbs agree with the pronoun, so custom pronouns say which they take. */
export const verbsAgree: Readonly<Record<Language, boolean>> = { en: true, de: true, cy: false };

/**
 * Message arguments for the detective: `$detectiveName`, `$pronouns` (a preset, or `custom`),
 * `$verbs` (`singular` or `plural`) and each pronoun form, with `$They` capitalised. Custom forms
 * only apply in the language they were typed for, and only when complete; otherwise neutral.
 */
export function detectiveArgs(localizer: Localizer, profile: DetectiveProfile, language: Language): MessageArgs {
  const { custom } = profile;
  const useCustom =
    profile.pronouns === 'custom' &&
    custom?.language === language &&
    customForms[language].every((form) => custom.forms[form]?.trim());
  const preset = profile.pronouns === 'custom' ? 'neutral' : profile.pronouns;
  const pronouns = useCustom ? 'custom' : preset;
  const forms = Object.fromEntries(
    pronounForms.map((form) => [
      form,
      (useCustom && custom!.forms[form]?.trim()) || localizer.formatIn(language, `pronoun-${form}`, { pronouns: preset }),
    ]),
  ) as Record<PronounForm, string>;
  const plural = useCustom ? custom!.plural : preset === 'neutral';
  return {
    detectiveName: profile.name.trim() || localizer.formatIn(language, 'default-name'),
    pronouns,
    verbs: plural ? 'plural' : 'singular',
    ...forms,
    They: forms.they.charAt(0).toLocaleUpperCase(language) + forms.they.slice(1),
  };
}
