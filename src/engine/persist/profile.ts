import type { Language } from '../ui/i18n/languages';

export const pronounSets = ['feminine', 'masculine', 'neutral', 'custom'] as const;
export type PronounSet = (typeof pronounSets)[number];

/** The player's detective (technical spec section 10). Cosmetic: it never changes the simulation. */
export interface DetectiveProfile {
  /** As typed; blank means the default name. */
  readonly name: string;
  readonly pronouns: PronounSet;
  /** Custom pronoun forms, entered for one language; other languages use the neutral forms. */
  readonly custom?: {
    readonly language: Language;
    readonly forms: Readonly<Record<string, string>>;
    readonly plural: boolean;
  };
  /** Which option is chosen for each appearance part; parts not listed use the first. */
  readonly appearance: Readonly<Record<string, number>>;
}

export const defaultProfile = (): DetectiveProfile => ({ name: '', pronouns: 'neutral', appearance: {} });
